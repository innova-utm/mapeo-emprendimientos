import { ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../common/auth/roles.guard.js';
import {
  EstadoEmprendimiento,
  EstadoPedido,
  EstadoRegistro,
  EstadoReporte,
  EstadoUsuario,
  MotivoReporte,
} from '../common/enums/index.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

describe('AdminService - Control operativo (v1.1-B)', () => {
  let catEmpRepo: any;
  let catProdRepo: any;
  let docLegalRepo: any;
  let docQb: any;
  let reporteRepo: any;
  let empRepo: any;
  let prodRepo: any;
  let prodQb: any;
  let pedidoRepo: any;
  let resenaRepo: any;
  let resenaQb: any;
  let ubicacionRepo: any;
  let ubicacionQb: any;
  let dataSource: any;
  let service: AdminService;

  beforeEach(() => {
    catEmpRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    catProdRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    docQb = {
      select: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    };
    docLegalRepo = {
      createQueryBuilder: vi.fn(() => docQb),
    };
    reporteRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    empRepo = {
      findOne: vi.fn(),
    };
    prodQb = {
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([]),
    };
    prodRepo = {
      createQueryBuilder: vi.fn(() => prodQb),
    };
    pedidoRepo = {
      findOne: vi.fn(),
    };
    resenaQb = {
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ promedio: '0', total: 0 }),
      getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    };
    resenaRepo = {
      createQueryBuilder: vi.fn(() => resenaQb),
      findOne: vi.fn(),
      save: vi.fn(async (v: any) => v),
    };
    ubicacionQb = {
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([]),
    };
    ubicacionRepo = {
      createQueryBuilder: vi.fn(() => ubicacionQb),
    };
    dataSource = {
      getRepository: vi.fn(),
      transaction: vi.fn(),
      query: vi.fn(),
    };

    service = new AdminService(
      catEmpRepo,
      catProdRepo,
      docLegalRepo,
      reporteRepo,
      empRepo,
      {} as any,
      prodRepo,
      pedidoRepo,
      dataSource,
      undefined,
      resenaRepo,
      ubicacionRepo,
    );
  });

  // ===========================================================================
  // 1. Catálogos y Documentos Legales
  // ===========================================================================

  it('lista categorías de emprendimiento (activas e inactivas) y aplica filtro opcional de estado', async () => {
    const categorias = [
      { id: 'c1', nombre: 'Artesanías', descripcion: null, estado: EstadoRegistro.ACTIVO },
      { id: 'c2', nombre: 'Gastronomía', descripcion: null, estado: EstadoRegistro.INACTIVO },
    ];
    catEmpRepo.find.mockResolvedValueOnce(categorias);

    const todas = await service.listarCategoriasEmprendimiento({});
    expect(catEmpRepo.find).toHaveBeenCalledWith({
      where: {},
      order: { nombre: 'ASC' },
      select: { id: true, nombre: true, descripcion: true, estado: true },
    });
    expect(todas).toHaveLength(2);

    catEmpRepo.find.mockResolvedValueOnce([categorias[1]]);
    const inactivas = await service.listarCategoriasEmprendimiento({
      estado: EstadoRegistro.INACTIVO,
    });
    expect(catEmpRepo.find).toHaveBeenLastCalledWith({
      where: { estado: EstadoRegistro.INACTIVO },
      order: { nombre: 'ASC' },
      select: { id: true, nombre: true, descripcion: true, estado: true },
    });
    expect(inactivas).toHaveLength(1);
    expect(inactivas[0].estado).toBe(EstadoRegistro.INACTIVO);
  });

  it('lista categorías de producto (activas e inactivas) con filtro opcional de estado', async () => {
    catProdRepo.find.mockResolvedValueOnce([
      { id: 'cp1', nombre: 'Bebidas', descripcion: null, estado: EstadoRegistro.INACTIVO },
    ]);

    const res = await service.listarCategoriasProducto({ estado: EstadoRegistro.INACTIVO });
    expect(catProdRepo.find).toHaveBeenCalledWith({
      where: { estado: EstadoRegistro.INACTIVO },
      order: { nombre: 'ASC' },
      select: { id: true, nombre: true, descripcion: true, estado: true },
    });
    expect(res).toHaveLength(1);
  });

  it('lista documentos legales ordenados por tipo y fecha/versión descendente con filtros opcionales', async () => {
    docQb.getMany.mockResolvedValueOnce([
      {
        id: 'doc-2',
        nombre: 'Términos v2',
        tipo: 'terminos',
        version: '2.0',
        contenidoUrl: 'https://example.com/terminos-v2',
        estado: EstadoRegistro.ACTIVO,
        fechaPublicacion: new Date('2026-06-01T00:00:00Z'),
      },
      {
        id: 'doc-1',
        nombre: 'Términos v1',
        tipo: 'terminos',
        version: '1.0',
        contenidoUrl: 'https://example.com/terminos-v1',
        estado: EstadoRegistro.INACTIVO,
        fechaPublicacion: new Date('2026-01-01T00:00:00Z'),
      },
    ]);

    const res = await service.listarDocumentosLegales({
      estado: EstadoRegistro.INACTIVO,
      tipo: 'terminos',
    });

    expect(docQb.orderBy).toHaveBeenCalledWith('d.tipo', 'ASC');
    expect(docQb.addOrderBy).toHaveBeenCalledWith('d.fechaPublicacion', 'DESC', 'NULLS LAST');
    expect(docQb.addOrderBy).toHaveBeenCalledWith('d.version', 'DESC');
    expect(docQb.andWhere).toHaveBeenCalledWith('d.estado = :estado', {
      estado: EstadoRegistro.INACTIVO,
    });
    expect(docQb.andWhere).toHaveBeenCalledWith('d.tipo = :tipo', { tipo: 'terminos' });
    expect(res).toHaveLength(2);
  });

  // ===========================================================================
  // 2. Detalle completo de emprendimiento para moderación
  // ===========================================================================

  it('devuelve ficha completa de un emprendimiento suspendido con titular, sucursales, conteos y reportes', async () => {
    const fechaImg1 = new Date('2026-01-01T00:00:00Z');
    const fechaImg2 = new Date('2026-01-02T00:00:00Z');

    empRepo.findOne.mockResolvedValueOnce({
      id: 'emp-1',
      usuarioId: 'usr-1',
      categoriaId: 'cat-1',
      nombre: 'Café Manabí',
      slug: 'cafe-manabi',
      descripcion: 'Café artesanal',
      historia: 'Desde 2018',
      telefonoWhatsapp: '+593991234567',
      estado: EstadoEmprendimiento.SUSPENDIDO,
      fechaCreacion: new Date('2026-01-01T00:00:00Z'),
      fechaActualizacion: null,
      categoria: { id: 'cat-1', nombre: 'Agroindustria' },
      usuario: {
        id: 'usr-1',
        nombres: 'Ana',
        apellidos: 'Gómez',
        telefono: '+593991234567',
        correo: 'ana@correo.com',
        estado: EstadoUsuario.ACTIVO,
      },
      imagenes: [
        { id: 'img-1', url: '/img/1.webp', esPrincipal: false, fechaCreacion: fechaImg1 },
        { id: 'img-2', url: '/img/2.webp', esPrincipal: true, fechaCreacion: fechaImg2 },
      ],
      redesSociales: [{ id: 'red-1', plataforma: 'instagram', url: 'https://ig.com/cafe' }],
    });

    ubicacionQb.getRawMany.mockResolvedValueOnce([
      {
        id: 'ubi-1',
        nombre_sucursal: 'Matriz',
        direccion: 'Av. Manabí',
        referencia: 'Frente al parque',
        horario_texto: 'Lun-Vie 08:00-18:00',
        estado: EstadoRegistro.ACTIVO,
        latitud: '-1.0546',
        longitud: '-80.4545',
        provincia_id: 'prov-1',
        provincia_nombre: 'Manabí',
        canton_id: 'cant-1',
        canton_nombre: 'Portoviejo',
        parroquia_id: 'parr-1',
        parroquia_nombre: '12 de Marzo',
      },
    ]);

    prodQb.getRawMany.mockResolvedValueOnce([
      { estado: EstadoRegistro.ACTIVO, total: '8' },
      { estado: EstadoRegistro.INACTIVO, total: '2' },
    ]);

    resenaQb.getRawOne.mockResolvedValueOnce({ promedio: '4.50', total: 4 });

    reporteRepo.find.mockResolvedValueOnce([
      {
        id: 'rep-1',
        reportadoPor: 'usr-2',
        reportadoPorUsuario: { nombres: 'Juan', apellidos: 'Pérez' },
        emprendimientoId: 'emp-1',
        emprendimiento: { nombre: 'Café Manabí', estado: EstadoEmprendimiento.SUSPENDIDO },
        pedidoId: 'ped-1',
        motivo: MotivoReporte.INCUMPLIMIENTO_PEDIDO,
        descripcion: 'No entregó a tiempo',
        estado: EstadoReporte.PENDIENTE,
        resueltoPor: null,
        resolucion: null,
        fechaCreacion: new Date('2026-05-01T00:00:00Z'),
        fechaResolucion: null,
      },
    ]);

    const res = await service.obtenerDetalleEmprendimiento('emp-1');

    expect(res.estado).toBe(EstadoEmprendimiento.SUSPENDIDO);
    expect(res.titular.nombreCompleto).toBe('Ana Gómez');
    expect(res.titular.correo).toBe('ana@correo.com');
    expect(res.imagenPrincipal).toBe('/img/2.webp');
    expect(res.imagenes[0].id).toBe('img-2');
    expect(res.ubicaciones[0].latitud).toBe(-1.0546);
    expect(res.ubicaciones[0].parroquia?.nombre).toBe('12 de Marzo');
    expect(res.conteoProductos).toEqual({ activos: 8, inactivos: 2, total: 10 });
    expect(res.calificacionPromedio).toBe(4.5);
    expect(res.totalResenas).toBe(4);
    expect(res.ultimosReportes).toHaveLength(1);
    expect(resenaQb.where).toHaveBeenCalledWith(
      'r.emprendimiento_id = :emprendimientoId AND r.estado = :estadoResena',
      { emprendimientoId: 'emp-1', estadoResena: EstadoRegistro.ACTIVO },
    );
  });

  it('lanza 404 al consultar detalle de un emprendimiento inexistente', async () => {
    empRepo.findOne.mockResolvedValueOnce(null);

    await expect(service.obtenerDetalleEmprendimiento('emp-missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  // ===========================================================================
  // 3. Detalle de pedido para auditoría de reportes
  // ===========================================================================

  it('devuelve el detalle auditable de un pedido con snapshots de ítems y partes involucradas', async () => {
    pedidoRepo.findOne.mockResolvedValueOnce({
      id: 'ped-1',
      codigoPedido: 'PED-000042',
      usuarioId: 'usr-comp',
      emprendimientoId: 'emp-1',
      nombreEmprendimientoSnapshot: 'Café Manabí (Original)',
      whatsappEmprendimientoSnapshot: '+593991234567',
      notaComprador: 'Entregar antes de las 17h00',
      totalReferencial: '17.00',
      estado: EstadoPedido.ENTREGADO,
      compradorConfirmoRecepcion: true,
      fechaConfirmacionComprador: new Date('2026-05-02T15:00:00Z'),
      fechaCreacion: new Date('2026-05-01T10:00:00Z'),
      fechaActualizacion: null,
      usuario: {
        id: 'usr-comp',
        nombres: 'Juan',
        apellidos: 'Pérez',
        telefono: '+593998887766',
        correo: 'juan@correo.com',
      },
      emprendimiento: {
        id: 'emp-1',
        nombre: 'Café Manabí',
        slug: 'cafe-manabi',
        estado: EstadoEmprendimiento.ACTIVO,
      },
      detalles: [
        {
          id: 'det-1',
          presentacionId: 'pres-1',
          nombreProducto: 'Café Tostado',
          nombrePresentacion: '500g',
          requiereCotizacion: false,
          precioUnitario: '8.50',
          cantidad: 2,
        },
      ],
    });

    const res = await service.obtenerDetallePedido('ped-1');

    expect(res.codigoPedido).toBe('PED-000042');
    expect(res.comprador.nombreCompleto).toBe('Juan Pérez');
    expect(res.emprendimiento.nombreSnapshot).toBe('Café Manabí (Original)');
    expect(res.emprendimiento.nombreActual).toBe('Café Manabí');
    expect(res.totalReferencial).toBe(17);
    expect(res.tieneItemsPorCotizar).toBe(false);
    expect(res.detalles[0].precioUnitario).toBe(8.5);
    expect(res.detalles[0].cantidad).toBe(2);
  });

  it('lanza 404 al consultar un pedido inexistente', async () => {
    pedidoRepo.findOne.mockResolvedValueOnce(null);

    await expect(service.obtenerDetallePedido('ped-missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  // ===========================================================================
  // 4. Moderación de reseñas (UGC)
  // ===========================================================================

  it('lista reseñas paginadas aplicando filtros por emprendimientoId, estado y calificacion', async () => {
    resenaQb.getManyAndCount.mockResolvedValueOnce([
      [
        {
          id: 'res-1',
          pedidoId: 'ped-1',
          usuarioId: 'usr-1',
          usuario: { nombres: 'María', apellidos: 'Solís' },
          emprendimientoId: 'emp-1',
          emprendimiento: { nombre: 'Café Manabí' },
          valoracion: 1,
          comentario: 'Comentario inapropiado',
          estado: EstadoRegistro.INACTIVO,
          motivoModeracion: 'Lenguaje ofensivo',
          fechaCreacion: new Date('2026-05-01T00:00:00Z'),
          fechaActualizacion: null,
        },
      ],
      1,
    ]);

    const res = await service.listarResenas({
      page: 1,
      limit: 10,
      emprendimientoId: 'emp-1',
      estado: EstadoRegistro.INACTIVO,
      calificacion: 1,
    });

    expect(resenaQb.andWhere).toHaveBeenCalledWith('r.emprendimientoId = :emprendimientoId', {
      emprendimientoId: 'emp-1',
    });
    expect(resenaQb.andWhere).toHaveBeenCalledWith('r.estado = :estado', {
      estado: EstadoRegistro.INACTIVO,
    });
    expect(resenaQb.andWhere).toHaveBeenCalledWith('r.valoracion = :calificacion', {
      calificacion: 1,
    });
    expect(res.total).toBe(1);
    expect(res.items[0].autorNombre).toBe('María Solís');
    expect(res.items[0].estado).toBe(EstadoRegistro.INACTIVO);
    expect(res.items[0].motivoModeracion).toBe('Lenguaje ofensivo');
  });

  it('oculta y restaura una reseña guardando o limpiando motivoModeracion, y lanza 404 si no existe', async () => {
    resenaRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.actualizarEstadoResena('res-missing', { estado: EstadoRegistro.INACTIVO }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const resena = {
      id: 'res-1',
      pedidoId: 'ped-1',
      usuarioId: 'usr-1',
      usuario: { nombres: 'María', apellidos: 'Solís' },
      emprendimientoId: 'emp-1',
      emprendimiento: { nombre: 'Café Manabí' },
      valoracion: 1,
      comentario: 'Texto abusivo',
      estado: EstadoRegistro.ACTIVO,
      motivoModeracion: null as string | null,
      fechaCreacion: new Date(),
      fechaActualizacion: null,
    };

    resenaRepo.findOne.mockResolvedValueOnce(resena);
    const oculta = await service.actualizarEstadoResena('res-1', {
      estado: EstadoRegistro.INACTIVO,
      motivo: 'Incumple políticas UGC',
    });
    expect(oculta.estado).toBe(EstadoRegistro.INACTIVO);
    expect(oculta.motivoModeracion).toBe('Incumple políticas UGC');

    resenaRepo.findOne.mockResolvedValueOnce(resena);
    const restaurada = await service.actualizarEstadoResena('res-1', {
      estado: EstadoRegistro.ACTIVO,
    });
    expect(restaurada.estado).toBe(EstadoRegistro.ACTIVO);
    expect(restaurada.motivoModeracion).toBeNull();
  });
});

describe('AdminController - protección de nuevas rutas v1.1-B', () => {
  const guard = new RolesGuard(new Reflector());
  const proto = AdminController.prototype as unknown as Record<string, () => void>;

  function crearContexto(handler: () => void, user?: { id: string; rol: string }): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => AdminController,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
  }

  const rutasV11B = [
    'listarCategoriasEmprendimiento',
    'listarCategoriasProducto',
    'listarDocumentosLegales',
    'obtenerDetalleEmprendimiento',
    'obtenerDetallePedido',
    'listarResenas',
    'actualizarEstadoResena',
  ];

  it.each(rutasV11B)('permite %s solo al rol administrador', (metodo) => {
    const handler = proto[metodo];
    expect(
      guard.canActivate(crearContexto(handler, { id: 'admin-1', rol: 'administrador' })),
    ).toBe(true);

    expect(() =>
      guard.canActivate(crearContexto(handler, { id: 'u-1', rol: 'consumidor' })),
    ).toThrow(ForbiddenException);

    expect(() =>
      guard.canActivate(crearContexto(handler, { id: 'u-2', rol: 'emprendedor' })),
    ).toThrow(ForbiddenException);

    expect(() => guard.canActivate(crearContexto(handler))).toThrow(ForbiddenException);
  });
});
