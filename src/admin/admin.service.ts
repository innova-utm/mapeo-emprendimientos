import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import type { CategoriaCatalogoDto, DocumentoLegalDto } from '../catalogos/dto/catalogo-response.dto.js';
import {
  AccionModeracion,
  EstadoEmprendimiento,
  EstadoPedido,
  EstadoRegistro,
  EstadoReporte,
  EstadoUsuario,
  TipoNotificacion,
} from '../common/enums/index.js';
import { ModeracionEmprendimiento } from '../confianza/entities/moderacion-emprendimiento.entity.js';
import { Reporte } from '../confianza/entities/reporte.entity.js';
import { Resena } from '../confianza/entities/resena.entity.js';
import { CategoriaEmprendimiento } from '../emprendimientos/entities/categoria-emprendimiento.entity.js';
import { Emprendimiento } from '../emprendimientos/entities/emprendimiento.entity.js';
import type { UbicacionResumenDto } from '../emprendimientos/dto/emprendimiento-response.dto.js';
import { Ubicacion } from '../geografia/entities/ubicacion.entity.js';
import {
  NotificationsService,
  type NotificacionPushPayload,
} from '../notifications/notifications.service.js';
import { Pedido } from '../pedidos/entities/pedido.entity.js';
import { CategoriaProducto } from '../productos/entities/categoria-producto.entity.js';
import { Producto } from '../productos/entities/producto.entity.js';
import { DocumentoLegal } from '../usuarios/entities/documento-legal.entity.js';
import { Rol } from '../usuarios/entities/rol.entity.js';
import { Usuario } from '../usuarios/entities/usuario.entity.js';
import type {
  CreateCategoriaAdminDto,
  CreateDocumentoLegalAdminDto,
  UpdateCategoriaAdminDto,
  UpdateDocumentoLegalAdminDto,
} from './dto/admin-catalogos.dto.js';
import type {
  ActualizarReporteAdminDto,
  ListarEmprendimientosAdminQueryDto,
  ListarReportesAdminQueryDto,
  ModerarEmprendimientoDto,
} from './dto/admin-moderacion.dto.js';
import type {
  EstadisticasDistribucionDto,
  EstadisticasResumenDto,
  ModeracionResponseDto,
  PaginatedEmprendimientosAdminDto,
  PaginatedReportesAdminDto,
  ReporteAdminResponseDto,
} from './dto/admin-response.dto.js';
import type {
  ActualizarEstadoResenaAdminDto,
  EmprendimientoAdminDetalleDto,
  ListarCategoriasAdminQueryDto,
  ListarDocumentosLegalesAdminQueryDto,
  ListarResenasAdminQueryDto,
  PaginatedResenasAdminDto,
  PedidoAdminDetalleDto,
  ResenaAdminItemDto,
} from './dto/admin-control-operativo.dto.js';
import type {
  ActualizarEstadoUsuarioAdminDto,
  CrearAdministradorDto,
  ListarUsuariosAdminQueryDto,
  PaginatedUsuariosAdminDto,
  UsuarioAdminItemDto,
} from './dto/admin-usuarios.dto.js';

interface UbicacionAdminRawRow {
  id: string;
  nombre_sucursal: string | null;
  direccion: string;
  referencia: string | null;
  horario_texto: string | null;
  estado: EstadoRegistro;
  latitud: string | number;
  longitud: string | number;
  canton_id: string;
  canton_nombre: string;
  provincia_id: string;
  provincia_nombre: string;
  parroquia_id: string | null;
  parroquia_nombre: string | null;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectRepository(CategoriaEmprendimiento)
    private readonly catEmpRepo: Repository<CategoriaEmprendimiento>,
    @InjectRepository(CategoriaProducto)
    private readonly catProdRepo: Repository<CategoriaProducto>,
    @InjectRepository(DocumentoLegal)
    private readonly docLegalRepo: Repository<DocumentoLegal>,
    @InjectRepository(Reporte)
    private readonly reporteRepo: Repository<Reporte>,
    @InjectRepository(Emprendimiento)
    private readonly empRepo: Repository<Emprendimiento>,
    @InjectRepository(Usuario)
    private readonly usuarioRepo: Repository<Usuario>,
    @InjectRepository(Producto)
    private readonly prodRepo: Repository<Producto>,
    @InjectRepository(Pedido)
    private readonly pedidoRepo: Repository<Pedido>,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(Rol)
    private readonly rolRepo?: Repository<Rol>,
    @Optional()
    @InjectRepository(Resena)
    private readonly resenaRepo?: Repository<Resena>,
    @Optional()
    @InjectRepository(Ubicacion)
    private readonly ubicacionRepo?: Repository<Ubicacion>,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  // ===========================================================================
  // Catálogos (RF-ADM-02, RF-ADM-03)
  // ===========================================================================

  async crearCategoriaEmprendimiento(dto: CreateCategoriaAdminDto): Promise<CategoriaCatalogoDto> {
    try {
      const entity = this.catEmpRepo.create({
        nombre: dto.nombre,
        descripcion: dto.descripcion ?? null,
        estado: dto.estado ?? EstadoRegistro.ACTIVO,
      });
      return await this.catEmpRepo.save(entity);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException('Ya existe una categoría de emprendimiento con ese nombre');
      }
      throw err;
    }
  }

  async actualizarCategoriaEmprendimiento(
    id: string,
    dto: UpdateCategoriaAdminDto,
  ): Promise<CategoriaCatalogoDto> {
    const cat = await this.catEmpRepo.findOne({ where: { id } });
    if (!cat) {
      throw new NotFoundException('Categoría de emprendimiento no encontrada');
    }

    if (dto.nombre !== undefined) cat.nombre = dto.nombre;
    if (dto.descripcion !== undefined) cat.descripcion = dto.descripcion;
    if (dto.estado !== undefined) cat.estado = dto.estado;

    try {
      return await this.catEmpRepo.save(cat);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException('Ya existe una categoría de emprendimiento con ese nombre');
      }
      throw err;
    }
  }

  async crearCategoriaProducto(dto: CreateCategoriaAdminDto): Promise<CategoriaCatalogoDto> {
    try {
      const entity = this.catProdRepo.create({
        nombre: dto.nombre,
        descripcion: dto.descripcion ?? null,
        estado: dto.estado ?? EstadoRegistro.ACTIVO,
      });
      return await this.catProdRepo.save(entity);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException('Ya existe una categoría de producto con ese nombre');
      }
      throw err;
    }
  }

  async actualizarCategoriaProducto(
    id: string,
    dto: UpdateCategoriaAdminDto,
  ): Promise<CategoriaCatalogoDto> {
    const cat = await this.catProdRepo.findOne({ where: { id } });
    if (!cat) {
      throw new NotFoundException('Categoría de producto no encontrada');
    }

    if (dto.nombre !== undefined) cat.nombre = dto.nombre;
    if (dto.descripcion !== undefined) cat.descripcion = dto.descripcion;
    if (dto.estado !== undefined) cat.estado = dto.estado;

    try {
      return await this.catProdRepo.save(cat);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException('Ya existe una categoría de producto con ese nombre');
      }
      throw err;
    }
  }

  // ===========================================================================
  // Documentos legales (RF-ADM-10)
  // ===========================================================================

  async crearDocumentoLegal(dto: CreateDocumentoLegalAdminDto): Promise<DocumentoLegalDto> {
    const estado = dto.estado ?? EstadoRegistro.ACTIVO;
    const fechaPublicacion = dto.fechaPublicacion
      ? new Date(dto.fechaPublicacion)
      : estado === EstadoRegistro.ACTIVO
        ? new Date()
        : null;

    try {
      const entity = this.docLegalRepo.create({
        nombre: dto.nombre,
        tipo: dto.tipo,
        version: dto.version,
        contenidoUrl: dto.contenidoUrl,
        estado,
        fechaPublicacion,
      });
      return await this.docLegalRepo.save(entity);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          'Ya existe un documento legal con el mismo tipo y versión',
        );
      }
      throw err;
    }
  }

  async actualizarDocumentoLegal(
    id: string,
    dto: UpdateDocumentoLegalAdminDto,
  ): Promise<DocumentoLegalDto> {
    const doc = await this.docLegalRepo.findOne({ where: { id } });
    if (!doc) {
      throw new NotFoundException('Documento legal no encontrado');
    }

    if (dto.nombre !== undefined) doc.nombre = dto.nombre;
    if (dto.contenidoUrl !== undefined) doc.contenidoUrl = dto.contenidoUrl;
    if (dto.estado !== undefined) doc.estado = dto.estado;
    if (dto.fechaPublicacion !== undefined) {
      doc.fechaPublicacion = dto.fechaPublicacion ? new Date(dto.fechaPublicacion) : null;
    }

    return this.docLegalRepo.save(doc);
  }

  // ===========================================================================
  // Bandeja de reportes (RF-ADM-04, RF-ADM-05)
  // ===========================================================================

  async listarReportes(query: ListarReportesAdminQueryDto): Promise<PaginatedReportesAdminDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.reporteRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.reportadoPorUsuario', 'u')
      .leftJoinAndSelect('r.emprendimiento', 'e')
      .orderBy('r.fechaCreacion', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.estado) {
      qb.andWhere('r.estado = :estado', { estado: query.estado });
    }
    if (query.motivo) {
      qb.andWhere('r.motivo = :motivo', { motivo: query.motivo });
    }

    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((r) => this.mapReporteAdmin(r)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async actualizarReporte(
    adminId: string,
    reporteId: string,
    dto: ActualizarReporteAdminDto,
  ): Promise<ReporteAdminResponseDto> {
    const reporte = await this.reporteRepo.findOne({
      where: { id: reporteId },
      relations: { reportadoPorUsuario: true, emprendimiento: true },
    });
    if (!reporte) {
      throw new NotFoundException('Reporte no encontrado');
    }

    const estadoAnterior = reporte.estado;
    reporte.estado = dto.estado;
    if (dto.resolucion !== undefined) {
      reporte.resolucion = dto.resolucion;
    }

    const esCierre =
      dto.estado === EstadoReporte.RESUELTO || dto.estado === EstadoReporte.DESCARTADO;
    if (esCierre) {
      reporte.resueltoPor = adminId;
      reporte.fechaResolucion = new Date();
    }

    const guardado = await this.reporteRepo.save(reporte);

    if (estadoAnterior !== dto.estado && reporte.reportadoPor) {
      const etiquetaEstado = this.etiquetaEstadoReporte(guardado.estado);
      const nombreEmp = reporte.emprendimiento?.nombre;
      const contextoEmp = nombreEmp ? ` sobre ${nombreEmp}` : '';
      this.despacharNotificacion(reporte.reportadoPor, {
        tipo: TipoNotificacion.REPORTE_ACTUALIZADO,
        title: 'Actualización de tu reporte',
        body: `Tu reporte${contextoEmp} pasó a estado ${etiquetaEstado}.`,
        data: {
          tipo: TipoNotificacion.REPORTE_ACTUALIZADO,
          reporteId: guardado.id,
          estado: guardado.estado,
          ...(guardado.resolucion ? { resolucion: guardado.resolucion } : {}),
        },
      });
    }

    return this.mapReporteAdmin(guardado);
  }

  // ===========================================================================
  // Moderación reactiva de emprendimientos (RF-ADM-06, RF-ADM-07, RN-14/RN-16)
  // ===========================================================================

  async listarEmprendimientos(
    query: ListarEmprendimientosAdminQueryDto,
  ): Promise<PaginatedEmprendimientosAdminDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.empRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.usuario', 'u')
      .leftJoinAndSelect('e.categoria', 'c')
      .orderBy('e.fechaCreacion', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.estado) {
      qb.andWhere('e.estado = :estado', { estado: query.estado });
    }
    if (query.categoriaId) {
      qb.andWhere('e.categoriaId = :categoriaId', { categoriaId: query.categoriaId });
    }
    if (query.cantonId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM ubicaciones ub WHERE ub.emprendimiento_id = e.id AND ub.canton_id = :cantonId)',
        { cantonId: query.cantonId },
      );
    } else if (query.provinciaId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM ubicaciones ub INNER JOIN cantones ca ON ca.id = ub.canton_id WHERE ub.emprendimiento_id = e.id AND ca.provincia_id = :provinciaId)',
        { provinciaId: query.provinciaId },
      );
    }

    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((e) => ({
        id: e.id,
        usuarioId: e.usuarioId,
        titularNombre: e.usuario ? `${e.usuario.nombres} ${e.usuario.apellidos}`.trim() : '',
        telefonoWhatsapp: e.telefonoWhatsapp,
        categoriaId: e.categoriaId,
        categoriaNombre: e.categoria?.nombre ?? '',
        nombre: e.nombre,
        slug: e.slug,
        estado: e.estado,
        fechaCreacion: e.fechaCreacion,
        fechaActualizacion: e.fechaActualizacion,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async moderarEmprendimiento(
    adminId: string,
    emprendimientoId: string,
    dto: ModerarEmprendimientoDto,
  ): Promise<ModeracionResponseDto> {
    let titularUsuarioId: string | null = null;
    let nombreEmprendimiento = '';

    const resultado = await this.dataSource.transaction(async (manager) => {
      const emp = await manager.findOne(Emprendimiento, {
        where: { id: emprendimientoId },
      });
      if (!emp) {
        throw new NotFoundException('Emprendimiento no encontrado');
      }
      titularUsuarioId = emp.usuarioId ?? null;
      nombreEmprendimiento = emp.nombre ?? '';

      let reporteVinculado: Reporte | null = null;
      if (dto.reporteId) {
        reporteVinculado = await manager.findOne(Reporte, {
          where: { id: dto.reporteId },
        });
        if (!reporteVinculado) {
          throw new NotFoundException('Reporte vinculado no encontrado');
        }
        if (reporteVinculado.emprendimientoId !== emprendimientoId) {
          throw new BadRequestException(
            'El reporte vinculado no pertenece a este emprendimiento',
          );
        }
      }

      const moderacion = manager.create(ModeracionEmprendimiento, {
        emprendimientoId,
        administradorId: adminId,
        reporteId: dto.reporteId ?? null,
        accion: dto.accion,
        motivo: dto.motivo,
      });
      const guardada = await manager.save(ModeracionEmprendimiento, moderacion);

      let estadoActual = emp.estado;
      if (dto.accion === AccionModeracion.SUSPENSION) {
        estadoActual = EstadoEmprendimiento.SUSPENDIDO;
        await manager.update(Emprendimiento, { id: emprendimientoId }, { estado: estadoActual });
      } else if (dto.accion === AccionModeracion.REACTIVACION) {
        estadoActual = EstadoEmprendimiento.ACTIVO;
        await manager.update(Emprendimiento, { id: emprendimientoId }, { estado: estadoActual });
      }

      let reporteCerrado = false;
      if (reporteVinculado && dto.cerrarReporte === true) {
        await manager.update(
          Reporte,
          { id: reporteVinculado.id },
          {
            estado: EstadoReporte.RESUELTO,
            resueltoPor: adminId,
            resolucion: dto.resolucionReporte ?? dto.motivo,
            fechaResolucion: new Date(),
          },
        );
        reporteCerrado = true;
      }

      return {
        id: guardada.id,
        emprendimientoId: guardada.emprendimientoId,
        administradorId: guardada.administradorId,
        reporteId: guardada.reporteId,
        accion: guardada.accion,
        motivo: guardada.motivo,
        fechaModeracion: guardada.fechaModeracion,
        estadoEmprendimientoActual: estadoActual,
        reporteCerrado,
      };
    });

    if (titularUsuarioId) {
      const { title, body } = this.construirTextoModeracion(
        dto.accion,
        nombreEmprendimiento,
        dto.motivo,
      );
      const accionNotif = resultado.accion ?? dto.accion;
      const motivoNotif = resultado.motivo ?? dto.motivo;
      this.despacharNotificacion(titularUsuarioId, {
        tipo: TipoNotificacion.EMPRENDIMIENTO_MODERADO,
        title,
        body,
        data: {
          tipo: TipoNotificacion.EMPRENDIMIENTO_MODERADO,
          emprendimientoId,
          emprendimientoNombre: nombreEmprendimiento,
          ...(accionNotif ? { accion: accionNotif } : {}),
          estado: resultado.estadoEmprendimientoActual,
          ...(motivoNotif ? { motivo: motivoNotif } : {}),
        },
      });
    }

    return resultado;
  }

  // ===========================================================================
  // Dashboard y estadísticas (RF-ADM-08, RF-ADM-09, RN-13/RN-15)
  // ===========================================================================

  async obtenerEstadisticasResumen(): Promise<EstadisticasResumenDto> {
    const [
      empRows,
      totalUsuarios,
      usuariosVerificados,
      totalProductosActivos,
      pedidoRows,
      entregadosConfirmados,
    ] = await Promise.all([
      this.empRepo
        .createQueryBuilder('e')
        .select('e.estado', 'estado')
        .addSelect('COUNT(e.id)', 'total')
        .groupBy('e.estado')
        .getRawMany<{ estado: EstadoEmprendimiento; total: string }>(),
      this.usuarioRepo.count(),
      this.usuarioRepo.count({ where: { telefonoVerificado: true } }),
      this.prodRepo.count({ where: { estado: EstadoRegistro.ACTIVO } }),
      this.pedidoRepo
        .createQueryBuilder('p')
        .select('p.estado', 'estado')
        .addSelect('COUNT(p.id)', 'total')
        .groupBy('p.estado')
        .getRawMany<{ estado: EstadoPedido; total: string }>(),
      this.pedidoRepo.count({
        where: { estado: EstadoPedido.ENTREGADO, compradorConfirmoRecepcion: true },
      }),
    ]);

    const empMap = new Map(empRows.map((r) => [r.estado, Number(r.total)]));
    const empActivo = empMap.get(EstadoEmprendimiento.ACTIVO) ?? 0;
    const empInactivo = empMap.get(EstadoEmprendimiento.INACTIVO) ?? 0;
    const empSuspendido = empMap.get(EstadoEmprendimiento.SUSPENDIDO) ?? 0;

    const pedMap = new Map(pedidoRows.map((r) => [r.estado, Number(r.total)]));
    const pedNuevo = pedMap.get(EstadoPedido.NUEVO) ?? 0;
    const pedConfirmado = pedMap.get(EstadoPedido.CONFIRMADO) ?? 0;
    const pedPreparando = pedMap.get(EstadoPedido.PREPARANDO) ?? 0;
    const pedEntregado = pedMap.get(EstadoPedido.ENTREGADO) ?? 0;
    const pedCancelado = pedMap.get(EstadoPedido.CANCELADO) ?? 0;

    return {
      emprendimientosPorEstado: {
        activo: empActivo,
        inactivo: empInactivo,
        suspendido: empSuspendido,
        total: empActivo + empInactivo + empSuspendido,
      },
      totalUsuarios,
      usuariosVerificados,
      totalProductosActivos,
      pedidosPorEstado: {
        nuevo: pedNuevo,
        confirmado: pedConfirmado,
        preparando: pedPreparando,
        entregado: pedEntregado,
        cancelado: pedCancelado,
        total: pedNuevo + pedConfirmado + pedPreparando + pedEntregado + pedCancelado,
        entregadosConfirmadosPorComprador: entregadosConfirmados,
      },
    };
  }

  async obtenerEstadisticasDistribucion(): Promise<EstadisticasDistribucionDto> {
    const [porCategoria, porUbicacion, topEmprendimientos] = await Promise.all([
      this.dataSource.query<
        Array<{ categoriaId: string; categoriaNombre: string; total: string }>
      >(
        `SELECT c.id AS "categoriaId",
                c.nombre AS "categoriaNombre",
                COUNT(e.id)::text AS "total"
         FROM categorias_emprendimiento c
         INNER JOIN emprendimientos e ON e.categoria_id = c.id
         WHERE e.estado = $1
         GROUP BY c.id, c.nombre
         ORDER BY COUNT(e.id) DESC, c.nombre ASC`,
        [EstadoEmprendimiento.ACTIVO],
      ),
      this.dataSource.query<
        Array<{
          provinciaId: string;
          provinciaNombre: string;
          cantonId: string;
          cantonNombre: string;
          total: string;
        }>
      >(
        `SELECT pr.id AS "provinciaId",
                pr.nombre AS "provinciaNombre",
                ca.id AS "cantonId",
                ca.nombre AS "cantonNombre",
                COUNT(DISTINCT e.id)::text AS "total"
         FROM ubicaciones ub
         INNER JOIN emprendimientos e ON e.id = ub.emprendimiento_id
         INNER JOIN cantones ca ON ca.id = ub.canton_id
         INNER JOIN provincias pr ON pr.id = ca.provincia_id
         WHERE e.estado = $1 AND ub.estado = $2
         GROUP BY pr.id, pr.nombre, ca.id, ca.nombre
         ORDER BY COUNT(DISTINCT e.id) DESC, pr.nombre ASC, ca.nombre ASC`,
        [EstadoEmprendimiento.ACTIVO, EstadoRegistro.ACTIVO],
      ),
      this.dataSource.query<
        Array<{
          emprendimientoId: string;
          nombre: string;
          slug: string;
          pedidosEntregados: string;
          pedidosConfirmadosPorComprador: string;
          promedioValoracion: string | null;
          totalResenas: string;
        }>
      >(
        `SELECT e.id AS "emprendimientoId",
                e.nombre AS "nombre",
                e.slug AS "slug",
                COUNT(DISTINCT p.id)::text AS "pedidosEntregados",
                COUNT(DISTINCT p.id) FILTER (WHERE p.comprador_confirmo_recepcion = TRUE)::text AS "pedidosConfirmadosPorComprador",
                ROUND(AVG(r.valoracion)::numeric, 2)::text AS "promedioValoracion",
                COUNT(DISTINCT r.id)::text AS "totalResenas"
         FROM emprendimientos e
         INNER JOIN pedidos p ON p.emprendimiento_id = e.id AND p.estado = $1
         LEFT JOIN resenas r ON r.emprendimiento_id = e.id AND r.estado = $2
         GROUP BY e.id, e.nombre, e.slug
         ORDER BY COUNT(DISTINCT p.id) DESC, AVG(r.valoracion) DESC NULLS LAST
         LIMIT 10`,
        [EstadoPedido.ENTREGADO, EstadoRegistro.ACTIVO],
      ),
    ]);

    return {
      emprendimientosPorCategoria: porCategoria.map((r) => ({
        categoriaId: r.categoriaId,
        categoriaNombre: r.categoriaNombre,
        total: Number(r.total),
      })),
      emprendimientosPorUbicacion: porUbicacion.map((r) => ({
        provinciaId: r.provinciaId,
        provinciaNombre: r.provinciaNombre,
        cantonId: r.cantonId,
        cantonNombre: r.cantonNombre,
        total: Number(r.total),
      })),
      topEmprendimientosPorPedidosEntregados: topEmprendimientos.map((r) => ({
        emprendimientoId: r.emprendimientoId,
        nombre: r.nombre,
        slug: r.slug,
        pedidosEntregados: Number(r.pedidosEntregados),
        pedidosConfirmadosPorComprador: Number(r.pedidosConfirmadosPorComprador),
        promedioValoracion: r.promedioValoracion !== null ? Number(r.promedioValoracion) : null,
        totalResenas: Number(r.totalResenas),
      })),
    };
  }

  // ===========================================================================
  // Gestión de usuarios y administradores (v1.1-A)
  // ===========================================================================

  async listarUsuarios(query: ListarUsuariosAdminQueryDto): Promise<PaginatedUsuariosAdminDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const qb = this.usuarioRepo
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.rol', 'r')
      .orderBy('u.fechaCreacion', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.rol) {
      qb.andWhere('r.nombre = :rol', { rol: query.rol });
    }
    if (query.estado) {
      const estadoDb =
        query.estado === 'eliminado' ? EstadoUsuario.INACTIVO : (query.estado as EstadoUsuario);
      qb.andWhere('u.estado = :estado', { estado: estadoDb });
    }
    if (query.q && query.q.length > 0) {
      const busqueda = `%${query.q}%`;
      qb.andWhere(
        "(u.nombres ILIKE :q OR u.apellidos ILIKE :q OR CONCAT(u.nombres, ' ', u.apellidos) ILIKE :q OR u.correo ILIKE :q OR u.telefono ILIKE :q)",
        { q: busqueda },
      );
    }

    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((u) => this.mapUsuarioAdmin(u)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async crearAdministrador(dto: CrearAdministradorDto): Promise<UsuarioAdminItemDto> {
    const correo = dto.correo.trim().toLowerCase();
    const existente = await this.usuarioRepo.findOne({
      where: [{ correo }, { telefono: dto.telefono }],
    });
    if (existente) {
      if (existente.correo === correo) {
        throw new ConflictException('El correo ya está registrado por otro usuario');
      }
      throw new ConflictException('El teléfono ya está registrado por otro usuario');
    }

    const rolRepo = this.rolRepo ?? this.dataSource.getRepository(Rol);
    const rolAdmin = await rolRepo.findOne({ where: { nombre: 'administrador' } });
    if (!rolAdmin) {
      throw new InternalServerErrorException('Rol administrador no configurado (ejecuta el seed)');
    }

    const contrasenaHash = await bcrypt.hash(dto.contrasena, 12);

    try {
      const nuevo = this.usuarioRepo.create({
        rolId: rolAdmin.id,
        nombres: dto.nombres,
        apellidos: dto.apellidos,
        correo,
        correoVerificado: false,
        telefono: dto.telefono,
        telefonoVerificado: true,
        contrasena: contrasenaHash,
        estado: EstadoUsuario.ACTIVO,
      });
      const guardado = await this.usuarioRepo.save(nuevo);
      guardado.rol = rolAdmin;
      return this.mapUsuarioAdmin(guardado);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException('El correo o teléfono ya está registrado por otro usuario');
      }
      throw err;
    }
  }

  async actualizarEstadoUsuario(
    adminId: string,
    usuarioId: string,
    dto: ActualizarEstadoUsuarioAdminDto,
  ): Promise<UsuarioAdminItemDto> {
    if (usuarioId === adminId && dto.estado === EstadoUsuario.SUSPENDIDO) {
      throw new BadRequestException('No puedes suspender tu propia cuenta de administrador');
    }

    const usuario = await this.usuarioRepo.findOne({
      where: { id: usuarioId },
      relations: { rol: true },
    });
    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    usuario.estado = dto.estado;
    const guardado = await this.usuarioRepo.save(usuario);
    return this.mapUsuarioAdmin(guardado);
  }

  // ===========================================================================
  // Control operativo para el panel administrativo (v1.1-B)
  // ===========================================================================

  async listarCategoriasEmprendimiento(
    query: ListarCategoriasAdminQueryDto,
  ): Promise<CategoriaCatalogoDto[]> {
    const where = query.estado ? { estado: query.estado } : {};
    return this.catEmpRepo.find({
      where,
      order: { nombre: 'ASC' },
      select: { id: true, nombre: true, descripcion: true, estado: true },
    });
  }

  async listarCategoriasProducto(
    query: ListarCategoriasAdminQueryDto,
  ): Promise<CategoriaCatalogoDto[]> {
    const where = query.estado ? { estado: query.estado } : {};
    return this.catProdRepo.find({
      where,
      order: { nombre: 'ASC' },
      select: { id: true, nombre: true, descripcion: true, estado: true },
    });
  }

  async listarDocumentosLegales(
    query: ListarDocumentosLegalesAdminQueryDto,
  ): Promise<DocumentoLegalDto[]> {
    const qb = this.docLegalRepo
      .createQueryBuilder('d')
      .select([
        'd.id',
        'd.nombre',
        'd.tipo',
        'd.version',
        'd.contenidoUrl',
        'd.estado',
        'd.fechaPublicacion',
      ])
      .orderBy('d.tipo', 'ASC')
      .addOrderBy('d.fechaPublicacion', 'DESC', 'NULLS LAST')
      .addOrderBy('d.version', 'DESC');

    if (query.estado) {
      qb.andWhere('d.estado = :estado', { estado: query.estado });
    }
    if (query.tipo && query.tipo.length > 0) {
      qb.andWhere('d.tipo = :tipo', { tipo: query.tipo });
    }

    return qb.getMany();
  }

  async obtenerDetalleEmprendimiento(
    emprendimientoId: string,
  ): Promise<EmprendimientoAdminDetalleDto> {
    const emp = await this.empRepo.findOne({
      where: { id: emprendimientoId },
      relations: {
        usuario: true,
        categoria: true,
        imagenes: true,
        redesSociales: true,
      },
    });
    if (!emp) {
      throw new NotFoundException('Emprendimiento no encontrado');
    }

    const ubicacionRepo = this.ubicacionRepo ?? this.dataSource.getRepository(Ubicacion);
    const resenaRepo = this.resenaRepo ?? this.dataSource.getRepository(Resena);

    const [ubicacionesRaw, productoRows, resenaStats, ultimosReportes] = await Promise.all([
      ubicacionRepo
        .createQueryBuilder('u')
        .innerJoin('u.canton', 'c')
        .innerJoin('c.provincia', 'p')
        .leftJoin('u.parroquia', 'pa')
        .select('u.id', 'id')
        .addSelect('u.nombre_sucursal', 'nombre_sucursal')
        .addSelect('u.direccion', 'direccion')
        .addSelect('u.referencia', 'referencia')
        .addSelect('u.horario_texto', 'horario_texto')
        .addSelect('u.estado', 'estado')
        .addSelect('ST_Y(u.coordenadas::geometry)', 'latitud')
        .addSelect('ST_X(u.coordenadas::geometry)', 'longitud')
        .addSelect('c.id', 'canton_id')
        .addSelect('c.nombre', 'canton_nombre')
        .addSelect('p.id', 'provincia_id')
        .addSelect('p.nombre', 'provincia_nombre')
        .addSelect('pa.id', 'parroquia_id')
        .addSelect('pa.nombre', 'parroquia_nombre')
        .where('u.emprendimiento_id = :emprendimientoId', { emprendimientoId })
        .orderBy('u.fecha_creacion', 'ASC')
        .getRawMany<UbicacionAdminRawRow>(),
      this.prodRepo
        .createQueryBuilder('p')
        .select('p.estado', 'estado')
        .addSelect('COUNT(p.id)', 'total')
        .where('p.emprendimiento_id = :emprendimientoId', { emprendimientoId })
        .groupBy('p.estado')
        .getRawMany<{ estado: EstadoRegistro; total: string }>(),
      resenaRepo
        .createQueryBuilder('r')
        .select('COALESCE(ROUND(AVG(r.valoracion)::numeric, 2), 0)', 'promedio')
        .addSelect('COUNT(r.id)::int', 'total')
        .where('r.emprendimiento_id = :emprendimientoId AND r.estado = :estadoResena', {
          emprendimientoId,
          estadoResena: EstadoRegistro.ACTIVO,
        })
        .getRawOne<{ promedio: string | number; total: string | number }>(),
      this.reporteRepo.find({
        where: { emprendimientoId },
        relations: { reportadoPorUsuario: true, emprendimiento: true },
        order: { fechaCreacion: 'DESC' },
        take: 10,
      }),
    ]);

    const imagenesOrdenadas = [...(emp.imagenes ?? [])].sort((a, b) => {
      if (a.esPrincipal !== b.esPrincipal) return a.esPrincipal ? -1 : 1;
      return a.fechaCreacion.getTime() - b.fechaCreacion.getTime();
    });
    const portada = imagenesOrdenadas.find((img) => img.esPrincipal) ?? null;

    const ubicaciones: UbicacionResumenDto[] = ubicacionesRaw.map((row) => ({
      id: row.id,
      nombreSucursal: row.nombre_sucursal,
      direccion: row.direccion,
      referencia: row.referencia,
      horarioTexto: row.horario_texto,
      latitud: Number(row.latitud),
      longitud: Number(row.longitud),
      estado: row.estado,
      provincia: { id: row.provincia_id, nombre: row.provincia_nombre },
      canton: { id: row.canton_id, nombre: row.canton_nombre },
      parroquia: row.parroquia_id
        ? { id: row.parroquia_id, nombre: row.parroquia_nombre ?? '' }
        : null,
    }));

    const prodMap = new Map(productoRows.map((r) => [r.estado, Number(r.total)]));
    const prodActivos = prodMap.get(EstadoRegistro.ACTIVO) ?? 0;
    const prodInactivos = prodMap.get(EstadoRegistro.INACTIVO) ?? 0;

    return {
      id: emp.id,
      nombre: emp.nombre,
      slug: emp.slug,
      descripcion: emp.descripcion,
      historia: emp.historia,
      telefonoWhatsapp: emp.telefonoWhatsapp,
      estado: emp.estado,
      categoria: {
        id: emp.categoria?.id ?? emp.categoriaId,
        nombre: emp.categoria?.nombre ?? '',
      },
      titular: {
        id: emp.usuario?.id ?? emp.usuarioId,
        nombres: emp.usuario?.nombres ?? '',
        apellidos: emp.usuario?.apellidos ?? '',
        nombreCompleto: emp.usuario
          ? `${emp.usuario.nombres} ${emp.usuario.apellidos}`.trim()
          : '',
        telefono: emp.usuario?.telefono ?? '',
        correo: emp.usuario?.correo ?? null,
        estado: emp.usuario?.estado ?? EstadoUsuario.ACTIVO,
      },
      imagenPrincipal: portada ? portada.url : null,
      imagenes: imagenesOrdenadas.map((img) => ({
        id: img.id,
        url: img.url,
        esPrincipal: img.esPrincipal,
        fechaCreacion: img.fechaCreacion,
      })),
      redesSociales: (emp.redesSociales ?? []).map((red) => ({
        id: red.id,
        plataforma: red.plataforma,
        url: red.url,
      })),
      ubicaciones,
      conteoProductos: {
        activos: prodActivos,
        inactivos: prodInactivos,
        total: prodActivos + prodInactivos,
      },
      calificacionPromedio: Number(resenaStats?.promedio ?? 0),
      totalResenas: Number(resenaStats?.total ?? 0),
      ultimosReportes: ultimosReportes.map((r) => this.mapReporteAdmin(r)),
      fechaCreacion: emp.fechaCreacion,
      fechaActualizacion: emp.fechaActualizacion,
    };
  }

  async obtenerDetallePedido(pedidoId: string): Promise<PedidoAdminDetalleDto> {
    const pedido = await this.pedidoRepo.findOne({
      where: { id: pedidoId },
      relations: {
        usuario: true,
        emprendimiento: true,
        detalles: true,
      },
    });
    if (!pedido) {
      throw new NotFoundException('Pedido no encontrado');
    }

    const detalles = (pedido.detalles ?? []).map((d) => ({
      id: d.id,
      presentacionId: d.presentacionId,
      nombreProducto: d.nombreProducto,
      nombrePresentacion: d.nombrePresentacion,
      requiereCotizacion: d.requiereCotizacion,
      precioUnitario: d.precioUnitario !== null ? Number(d.precioUnitario) : null,
      cantidad: d.cantidad,
    }));

    return {
      id: pedido.id,
      codigoPedido: pedido.codigoPedido,
      estado: pedido.estado,
      comprador: {
        id: pedido.usuario?.id ?? pedido.usuarioId,
        nombres: pedido.usuario?.nombres ?? '',
        apellidos: pedido.usuario?.apellidos ?? '',
        nombreCompleto: pedido.usuario
          ? `${pedido.usuario.nombres} ${pedido.usuario.apellidos}`.trim()
          : '',
        telefono: pedido.usuario?.telefono ?? '',
        correo: pedido.usuario?.correo ?? null,
      },
      emprendimiento: {
        id: pedido.emprendimiento?.id ?? pedido.emprendimientoId,
        nombreSnapshot: pedido.nombreEmprendimientoSnapshot,
        whatsappSnapshot: pedido.whatsappEmprendimientoSnapshot,
        nombreActual: pedido.emprendimiento?.nombre ?? pedido.nombreEmprendimientoSnapshot,
        slug: pedido.emprendimiento?.slug ?? '',
        estado: pedido.emprendimiento?.estado ?? EstadoEmprendimiento.ACTIVO,
      },
      notaComprador: pedido.notaComprador,
      totalReferencial:
        pedido.totalReferencial !== null ? Number(pedido.totalReferencial) : null,
      tieneItemsPorCotizar: detalles.some((d) => d.requiereCotizacion),
      compradorConfirmoRecepcion: pedido.compradorConfirmoRecepcion,
      fechaConfirmacionComprador: pedido.fechaConfirmacionComprador,
      detalles,
      fechaCreacion: pedido.fechaCreacion,
      fechaActualizacion: pedido.fechaActualizacion,
    };
  }

  async listarResenas(query: ListarResenasAdminQueryDto): Promise<PaginatedResenasAdminDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const resenaRepo = this.resenaRepo ?? this.dataSource.getRepository(Resena);

    const qb = resenaRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.usuario', 'u')
      .leftJoinAndSelect('r.emprendimiento', 'e')
      .orderBy('r.fechaCreacion', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.emprendimientoId) {
      qb.andWhere('r.emprendimientoId = :emprendimientoId', {
        emprendimientoId: query.emprendimientoId,
      });
    }
    if (query.estado) {
      qb.andWhere('r.estado = :estado', { estado: query.estado });
    }
    if (query.calificacion !== undefined) {
      qb.andWhere('r.valoracion = :calificacion', { calificacion: query.calificacion });
    }

    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((r) => this.mapResenaAdmin(r)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async actualizarEstadoResena(
    resenaId: string,
    dto: ActualizarEstadoResenaAdminDto,
  ): Promise<ResenaAdminItemDto> {
    const resenaRepo = this.resenaRepo ?? this.dataSource.getRepository(Resena);
    const resena = await resenaRepo.findOne({
      where: { id: resenaId },
      relations: { usuario: true, emprendimiento: true },
    });
    if (!resena) {
      throw new NotFoundException('Reseña no encontrada');
    }

    resena.estado = dto.estado;
    if (dto.motivo !== undefined) {
      resena.motivoModeracion = dto.motivo;
    } else if (dto.estado === EstadoRegistro.ACTIVO) {
      resena.motivoModeracion = null;
    }

    const guardada = await resenaRepo.save(resena);
    return this.mapResenaAdmin(guardada);
  }

  private mapResenaAdmin(r: Resena): ResenaAdminItemDto {
    const autorNombre = r.usuario
      ? `${r.usuario.nombres} ${r.usuario.apellidos}`.trim()
      : '';

    return {
      id: r.id,
      pedidoId: r.pedidoId,
      usuarioId: r.usuarioId,
      autorNombre,
      emprendimientoId: r.emprendimientoId,
      emprendimientoNombre: r.emprendimiento?.nombre ?? '',
      valoracion: r.valoracion,
      comentario: r.comentario,
      estado: r.estado,
      motivoModeracion: r.motivoModeracion,
      fechaCreacion: r.fechaCreacion,
      fechaActualizacion: r.fechaActualizacion,
    };
  }

  private mapUsuarioAdmin(u: Usuario): UsuarioAdminItemDto {
    return {
      id: u.id,
      nombres: u.nombres,
      apellidos: u.apellidos,
      telefono: u.telefono,
      telefonoVerificado: u.telefonoVerificado,
      correo: u.correo,
      correoVerificado: u.correoVerificado,
      estado: u.estado,
      rol: u.rol?.nombre ?? '',
      fechaCreacion: u.fechaCreacion,
      fechaActualizacion: u.fechaActualizacion,
    };
  }

  private mapReporteAdmin(r: Reporte): ReporteAdminResponseDto {
    const reportadoPorNombre = r.reportadoPorUsuario
      ? `${r.reportadoPorUsuario.nombres} ${r.reportadoPorUsuario.apellidos}`.trim()
      : '';

    return {
      id: r.id,
      reportadoPor: r.reportadoPor,
      reportadoPorNombre,
      emprendimientoId: r.emprendimientoId,
      emprendimientoNombre: r.emprendimiento?.nombre ?? '',
      emprendimientoEstado: r.emprendimiento?.estado,
      pedidoId: r.pedidoId,
      motivo: r.motivo,
      descripcion: r.descripcion,
      estado: r.estado,
      resueltoPor: r.resueltoPor,
      resolucion: r.resolucion,
      fechaCreacion: r.fechaCreacion,
      fechaResolucion: r.fechaResolucion,
    };
  }

  private etiquetaEstadoReporte(estado: EstadoReporte): string {
    switch (estado) {
      case EstadoReporte.PENDIENTE:
        return 'pendiente';
      case EstadoReporte.EN_REVISION:
        return 'en revisión';
      case EstadoReporte.RESUELTO:
        return 'resuelto';
      case EstadoReporte.DESCARTADO:
        return 'descartado';
    }
  }

  private construirTextoModeracion(
    accion: AccionModeracion,
    nombreEmprendimiento: string,
    motivo: string,
  ): { title: string; body: string } {
    const nombre = nombreEmprendimiento || 'tu emprendimiento';
    const motivoRecortado = motivo.trim().length > 160 ? `${motivo.trim().slice(0, 157)}...` : motivo.trim();

    switch (accion) {
      case AccionModeracion.SUSPENSION:
        return {
          title: 'Emprendimiento suspendido',
          body: `${nombre} fue suspendido por moderación. Motivo: ${motivoRecortado}`,
        };
      case AccionModeracion.REACTIVACION:
        return {
          title: 'Emprendimiento reactivado',
          body: `${nombre} ha sido reactivado y vuelve a estar visible. Motivo: ${motivoRecortado}`,
        };
      case AccionModeracion.ADVERTENCIA:
        return {
          title: 'Advertencia de moderación',
          body: `${nombre} recibió una advertencia de moderación. Motivo: ${motivoRecortado}`,
        };
    }
  }

  private despacharNotificacion(usuarioId: string, payload: NotificacionPushPayload): void {
    if (!this.notificationsService) return;
    void this.notificationsService.enviarAUsuario(usuarioId, payload).catch((error) => {
      const detalle = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Error al enviar notificación (${payload.tipo ?? payload.data?.tipo ?? 'general'}) al usuario ${usuarioId}: ${detalle}`,
      );
    });
  }
}
