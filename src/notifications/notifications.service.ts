import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { cert, getApp, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging, type Messaging, type MulticastMessage } from 'firebase-admin/messaging';
import { In, Repository } from 'typeorm';
import { DispositivoPush } from '../usuarios/entities/dispositivo-push.entity.js';

export type NotificationsMode = 'fcm' | 'mock';

export interface NotificacionPushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface ResultadoEnvioPush {
  enviados: number;
  fallidos: number;
  desactivados: number;
  modo: NotificationsMode;
}

const FCM_MAX_TOKENS_POR_LOTE = 500;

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
   * Envía una notificación push a todos los dispositivos activos del usuario mediante
   * `sendEachForMulticast`. Desactiva automáticamente tokens inválidos o expirados.
   */
  async enviarAUsuario(
    usuarioId: string,
    payload: NotificacionPushPayload,
  ): Promise<ResultadoEnvioPush> {
    const dispositivos = await this.dispositivoRepo.find({
      where: { usuarioId, activo: true },
      select: { id: true, token: true },
    });

    const tokens = [...new Set(dispositivos.map((d) => d.token).filter((t) => t.length > 0))];
    if (tokens.length === 0) {
      this.logger.debug(`Usuario ${usuarioId} no tiene dispositivos push activos.`);
      return { enviados: 0, fallidos: 0, desactivados: 0, modo: this.modoActual };
    }

    const data = this.normalizarData(payload.data);

    if (this.modoActual === 'mock' || !this.messaging) {
      this.logger.log(
        `[MOCK FCM] Push a usuario ${usuarioId} (${tokens.length} dispositivo(s)): ` +
          `title="${payload.title}" body="${payload.body}" data=${JSON.stringify(data)}`,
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
        data,
        android: {
          priority: 'high',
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

        respuesta.responses.forEach((res, idx) => {
          if (res.success) return;
          const code = res.error?.code ?? 'unknown';
          if (CODIGOS_TOKEN_INVALIDO.has(code)) {
            tokensInvalidos.push(lote[idx]);
          } else {
            this.logger.warn(
              `Error FCM al enviar a usuario ${usuarioId} (código: ${code}): ${res.error?.message ?? 'sin detalle'}`,
            );
          }
        });
      } catch (error) {
        fallidos += lote.length;
        const detalle = error instanceof Error ? error.message : String(error);
        this.logger.error(
          `Error inesperado invocando FCM sendEachForMulticast para usuario ${usuarioId}: ${detalle}`,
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
          `Desactivados ${tokensInvalidos.length} token(s) FCM inválidos o expirados para usuario ${usuarioId}.`,
        );
      } catch (error) {
        const detalle = error instanceof Error ? error.message : String(error);
        this.logger.error(
          `No se pudieron desactivar tokens FCM inválidos para usuario ${usuarioId}: ${detalle}`,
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

  private normalizarData(data?: Record<string, string>): Record<string, string> {
    if (!data) return {};
    const resultado: Record<string, string> = {};
    for (const [clave, valor] of Object.entries(data)) {
      if (valor !== undefined && valor !== null) {
        resultado[clave] = String(valor);
      }
    }
    return resultado;
  }
}
