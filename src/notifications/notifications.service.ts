import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { cert, getApp, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging, type Messaging, type MulticastMessage } from 'firebase-admin/messaging';
import { In, Repository } from 'typeorm';
import { SeccionNotificacion, TipoNotificacion } from '../common/enums/index.js';
import { DispositivoPush } from '../usuarios/entities/dispositivo-push.entity.js';
import type {
  ListarNotificacionesQueryDto,
  MarcarTodasLeidasResponseDto,
  NotificacionResponseDto,
  PaginatedNotificacionesDto,
  ResumenNoLeidasResponseDto,
} from './dto/notificacion.dto.js';
import { Notificacion } from './entities/notificacion.entity.js';

export type NotificationsMode = 'fcm' | 'mock';

export interface NotificacionPushPayload {
  tipo?: TipoNotificacion;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface ResultadoEnvioPush {
  enviados: number;
  fallidos: number;
  desactivados: number;
  modo: NotificationsMode;
}

const FCM_MAX_TOKENS_POR_LOTE = 500;
const DB_MAX_INSERTS_POR_LOTE = 500;

const TIPOS_NOTIFICACION_VALIDOS = new Set<string>(Object.values(TipoNotificacion));

export const TIPOS_POR_SECCION: Record<SeccionNotificacion, TipoNotificacion[]> = {
  [SeccionNotificacion.PEDIDOS_RECIBIDOS]: [
    TipoNotificacion.PEDIDO_NUEVO,
    TipoNotificacion.PEDIDO_CONFIRMADO,
  ],
  [SeccionNotificacion.MIS_PEDIDOS]: [TipoNotificacion.PEDIDO_ESTADO],
  [SeccionNotificacion.FAVORITOS]: [TipoNotificacion.NUEVO_PRODUCTO],
  [SeccionNotificacion.MIS_REPORTES]: [TipoNotificacion.REPORTE_ACTUALIZADO],
  [SeccionNotificacion.MI_TIENDA]: [
    TipoNotificacion.EMPRENDIMIENTO_MODERADO,
    TipoNotificacion.NUEVA_RESENA,
    TipoNotificacion.NUEVO_FAVORITO,
  ],
};

const CODIGOS_TOKEN_INVALIDO = new Set<string>([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

/**
 * Parsea la credencial de cuenta de servicio de Firebase desde una cadena JSON
 * en una sola línea o codificada en Base64 (ideal para Render u otros PaaS).
 */
export function parsearCuentaServicioFirebase(raw: string): ServiceAccount {
  const trimmed = raw.trim();
  let parsed: unknown;

  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
    parsed = JSON.parse(decoded);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON no contiene un objeto JSON válido.');
  }

  const obj = parsed as Record<string, unknown>;
  const projectId =
    typeof obj.project_id === 'string'
      ? obj.project_id
      : typeof obj.projectId === 'string'
        ? obj.projectId
        : '';
  const clientEmail =
    typeof obj.client_email === 'string'
      ? obj.client_email
      : typeof obj.clientEmail === 'string'
        ? obj.clientEmail
        : '';
  const rawPrivateKey =
    typeof obj.private_key === 'string'
      ? obj.private_key
      : typeof obj.privateKey === 'string'
        ? obj.privateKey
        : '';

  if (!projectId || !clientEmail || !rawPrivateKey) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON debe incluir project_id, client_email y private_key.',
    );
  }

  return {
    projectId,
    clientEmail,
    privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
  };
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private messaging: Messaging | null = null;
  private modoActual: NotificationsMode = 'mock';

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(DispositivoPush)
    private readonly dispositivoRepo: Repository<DispositivoPush>,
    @InjectRepository(Notificacion)
    private readonly notificacionRepo: Repository<Notificacion>,
  ) {}

  get modo(): NotificationsMode {
    return this.modoActual;
  }

  onModuleInit(): void {
    const raw = this.configService.get<string>('app.firebaseServiceAccountJson', '').trim();
    if (!raw) {
      this.modoActual = 'mock';
      this.messaging = null;
      this.logger.log(
        'FIREBASE_SERVICE_ACCOUNT_JSON no configurada; NotificationsService iniciado en modo mock (consola).',
      );
      return;
    }

    try {
      const serviceAccount = parsearCuentaServicioFirebase(raw);
      const app =
        getApps().length > 0
          ? getApp()
          : initializeApp({
              credential: cert(serviceAccount),
            });
      this.messaging = getMessaging(app);
      this.modoActual = 'fcm';
      this.logger.log(
        `Firebase Admin SDK inicializado correctamente para notificaciones push (proyecto: ${serviceAccount.projectId}).`,
      );
    } catch (error) {
      this.modoActual = 'mock';
      this.messaging = null;
      const detalle = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `No se pudo inicializar Firebase Admin SDK (${detalle}). Fallback a modo mock en consola.`,
      );
    }
  }

  /**
   * Persiste la notificación en `notificaciones` y envía push a todos los dispositivos
   * activos del usuario mediante `sendEachForMulticast`.
   * Desactiva automáticamente tokens inválidos o expirados.
   */
  async enviarAUsuario(
    usuarioId: string,
    payload: NotificacionPushPayload,
  ): Promise<ResultadoEnvioPush> {
    const data = this.normalizarData(payload.data);
    await this.persistirHistorial([usuarioId], payload, data);

    const dispositivos = await this.dispositivoRepo.find({
      where: { usuarioId, activo: true },
      select: { id: true, token: true },
    });

    const tokens = [...new Set(dispositivos.map((d) => d.token).filter((t) => t.length > 0))];
    if (tokens.length === 0) {
      this.logger.debug(`Usuario ${usuarioId} no tiene dispositivos push activos.`);
      return { enviados: 0, fallidos: 0, desactivados: 0, modo: this.modoActual };
    }

    return this.enviarATokens(tokens, payload, data, `usuario ${usuarioId}`);
  }

  /**
   * Envío en lote: persiste el registro de notificación para cada usuario en `notificaciones`
   * y despacha push FCM multicast a todos sus dispositivos activos en lotes de hasta 500 tokens.
   */
  async enviarAUsuarios(
    usuarioIds: string[],
    payload: NotificacionPushPayload,
  ): Promise<ResultadoEnvioPush> {
    const idsUnicos = [...new Set(usuarioIds.filter((id) => typeof id === 'string' && id.length > 0))];
    if (idsUnicos.length === 0) {
      return { enviados: 0, fallidos: 0, desactivados: 0, modo: this.modoActual };
    }

    const data = this.normalizarData(payload.data);
    await this.persistirHistorial(idsUnicos, payload, data);

    const dispositivos = await this.dispositivoRepo.find({
      where: { usuarioId: In(idsUnicos), activo: true },
      select: { id: true, token: true },
    });

    const tokens = [...new Set(dispositivos.map((d) => d.token).filter((t) => t.length > 0))];
    if (tokens.length === 0) {
      this.logger.debug(`Ninguno de los ${idsUnicos.length} usuario(s) tiene dispositivos push activos.`);
      return { enviados: 0, fallidos: 0, desactivados: 0, modo: this.modoActual };
    }

    return this.enviarATokens(tokens, payload, data, `${idsUnicos.length} usuario(s)`);
  }

  // ---------------------------------------------------------------------------
  // Historial y contadores de no leídas (API /api/v1/notificaciones)
  // ---------------------------------------------------------------------------

  async listarPorUsuario(
    usuarioId: string,
    query: ListarNotificacionesQueryDto,
  ): Promise<PaginatedNotificacionesDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [items, total] = await this.notificacionRepo.findAndCount({
      where: { usuarioId },
      order: { fechaCreacion: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items: items.map((n) => this.mapNotificacion(n)),
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async obtenerResumenNoLeidas(usuarioId: string): Promise<ResumenNoLeidasResponseDto> {
    const rows = await this.notificacionRepo
      .createQueryBuilder('n')
      .select('n.tipo', 'tipo')
      .addSelect('COUNT(*)', 'cantidad')
      .where('n.usuario_id = :usuarioId AND n.leida = false', { usuarioId })
      .groupBy('n.tipo')
      .getRawMany<{ tipo: TipoNotificacion; cantidad: string | number }>();

    const resumen: ResumenNoLeidasResponseDto = {
      total: 0,
      pedidosRecibidos: 0,
      misPedidos: 0,
      favoritos: 0,
      misReportes: 0,
      miTienda: 0,
    };

    for (const row of rows) {
      const count = Number(row.cantidad) || 0;
      resumen.total += count;
      switch (row.tipo) {
        case TipoNotificacion.PEDIDO_NUEVO:
        case TipoNotificacion.PEDIDO_CONFIRMADO:
          resumen.pedidosRecibidos += count;
          break;
        case TipoNotificacion.PEDIDO_ESTADO:
          resumen.misPedidos += count;
          break;
        case TipoNotificacion.NUEVO_PRODUCTO:
          resumen.favoritos += count;
          break;
        case TipoNotificacion.REPORTE_ACTUALIZADO:
          resumen.misReportes += count;
          break;
        case TipoNotificacion.EMPRENDIMIENTO_MODERADO:
        case TipoNotificacion.NUEVA_RESENA:
        case TipoNotificacion.NUEVO_FAVORITO:
          resumen.miTienda += count;
          break;
      }
    }

    return resumen;
  }

  async marcarComoLeida(
    usuarioId: string,
    notificacionId: string,
  ): Promise<NotificacionResponseDto> {
    const notificacion = await this.notificacionRepo.findOne({
      where: { id: notificacionId, usuarioId },
    });

    if (!notificacion) {
      throw new NotFoundException('Notificación no encontrada');
    }

    if (!notificacion.leida) {
      await this.notificacionRepo.update({ id: notificacion.id, usuarioId }, { leida: true });
      notificacion.leida = true;
    }

    return this.mapNotificacion(notificacion);
  }

  async marcarTodasComoLeidas(
    usuarioId: string,
    seccion?: SeccionNotificacion,
  ): Promise<MarcarTodasLeidasResponseDto> {
    const where: Record<string, unknown> = { usuarioId, leida: false };
    if (seccion) {
      where.tipo = In(TIPOS_POR_SECCION[seccion]);
    }

    const resultado = await this.notificacionRepo.update(where, { leida: true });
    return { actualizadas: resultado.affected ?? 0 };
  }

  // ---------------------------------------------------------------------------
  // Helpers privados
  // ---------------------------------------------------------------------------

  private async persistirHistorial(
    usuarioIds: string[],
    payload: NotificacionPushPayload,
    dataNormalizada: Record<string, string>,
  ): Promise<void> {
    const tipo = this.resolverTipo(payload, dataNormalizada);
    if (!tipo) {
      this.logger.warn(
        `No se pudo persistir historial de notificación sin tipo válido (title="${payload.title}").`,
      );
      return;
    }

    const dataParaGuardar = Object.keys(dataNormalizada).length > 0 ? dataNormalizada : null;

    try {
      for (let i = 0; i < usuarioIds.length; i += DB_MAX_INSERTS_POR_LOTE) {
        const loteIds = usuarioIds.slice(i, i + DB_MAX_INSERTS_POR_LOTE);
        const entidades = loteIds.map((usuarioId) =>
          this.notificacionRepo.create({
            usuarioId,
            tipo,
            titulo: payload.title,
            cuerpo: payload.body,
            data: dataParaGuardar,
            leida: false,
          }),
        );
        await this.notificacionRepo.save(entidades);
      }
    } catch (error) {
      const detalle = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `No se pudo persistir historial de notificación (${tipo}) para ${usuarioIds.length} usuario(s): ${detalle}`,
      );
    }
  }

  private async enviarATokens(
    tokens: string[],
    payload: NotificacionPushPayload,
    data: Record<string, unknown>,
    etiquetaDestino: string,
  ): Promise<ResultadoEnvioPush> {
    const dataSanitizada = this.normalizarData(data);

    if (this.modoActual === 'mock' || !this.messaging) {
      this.logger.log(
        `[MOCK FCM] Push a ${etiquetaDestino} (${tokens.length} dispositivo(s)): ` +
          `title="${payload.title}" body="${payload.body}" data=${JSON.stringify(dataSanitizada)}`,
      );
      return { enviados: tokens.length, fallidos: 0, desactivados: 0, modo: 'mock' };
    }

    let enviados = 0;
    let fallidos = 0;
    const tokensInvalidos: string[] = [];

    for (let i = 0; i < tokens.length; i += FCM_MAX_TOKENS_POR_LOTE) {
      const lote = tokens.slice(i, i + FCM_MAX_TOKENS_POR_LOTE);
      const mensaje: MulticastMessage = {
        tokens: lote,
        notification: {
          title: payload.title,
          body: payload.body,
        },
        data: dataSanitizada,
        android: {
          priority: 'high',
          notification: {
            channelId: 'innova_notificaciones',
            sound: 'default',
            defaultVibrateTimings: true,
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
            },
          },
        },
      };

      try {
        const respuesta = await this.messaging.sendEachForMulticast(mensaje);
        enviados += respuesta.successCount;
        fallidos += respuesta.failureCount;

        if (respuesta.failureCount > 0) {
          respuesta.responses.forEach((res, idx) => {
            if (res.success) return;
            const code = res.error?.code ?? 'unknown';
            const message = res.error?.message ?? 'sin detalle';
            const tokenFallido = lote[idx];
            const tokenResumen =
              tokenFallido.length > 12 ? `${tokenFallido.slice(0, 12)}...` : tokenFallido;

            this.logger.warn(
              `Error FCM al enviar a ${etiquetaDestino} (token[${idx}]=${tokenResumen}, código: ${code}): ${message}`,
            );

            if (CODIGOS_TOKEN_INVALIDO.has(code)) {
              tokensInvalidos.push(tokenFallido);
            }
          });
        }
      } catch (error) {
        fallidos += lote.length;
        const detalle = error instanceof Error ? error.message : String(error);
        this.logger.error(
          `Error inesperado invocando FCM sendEachForMulticast para ${etiquetaDestino}: ${detalle}`,
        );
      }
    }

    if (tokensInvalidos.length > 0) {
      try {
        await this.dispositivoRepo.update(
          { token: In(tokensInvalidos) },
          { activo: false, fechaActualizacion: new Date() },
        );
        this.logger.log(
          `Desactivados ${tokensInvalidos.length} token(s) FCM inválidos o expirados para ${etiquetaDestino}.`,
        );
      } catch (error) {
        const detalle = error instanceof Error ? error.message : String(error);
        this.logger.error(
          `No se pudieron desactivar tokens FCM inválidos para ${etiquetaDestino}: ${detalle}`,
        );
      }
    }

    return {
      enviados,
      fallidos,
      desactivados: tokensInvalidos.length,
      modo: 'fcm',
    };
  }

  private resolverTipo(
    payload: NotificacionPushPayload,
    dataNormalizada: Record<string, string>,
  ): TipoNotificacion | null {
    const candidato = payload.tipo ?? dataNormalizada.tipo;
    if (candidato && TIPOS_NOTIFICACION_VALIDOS.has(candidato)) {
      return candidato as TipoNotificacion;
    }
    return null;
  }

  private normalizarData(data?: Record<string, unknown>): Record<string, string> {
    if (!data) return {};
    const resultado: Record<string, string> = {};
    for (const [clave, valor] of Object.entries(data)) {
      if (valor !== undefined && valor !== null) {
        resultado[clave] = String(valor);
      }
    }
    return resultado;
  }

  private mapNotificacion(n: Notificacion): NotificacionResponseDto {
    return {
      id: n.id,
      tipo: n.tipo,
      titulo: n.titulo,
      cuerpo: n.cuerpo,
      data: n.data ?? null,
      leida: n.leida,
      fechaCreacion: n.fechaCreacion,
    };
  }
}
