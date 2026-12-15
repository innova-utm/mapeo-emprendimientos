import { EstadoEmprendimiento, EstadoRegistro, TipoNotificacion } from '../common/enums/index.js';
import { FavoritosService } from './favoritos.service.js';

describe('FavoritosService - notificaciones de nuevo favorito', () => {
  let empFavRepo: any;
  let prodFavRepo: any;
  let empRepo: any;
  let prodRepo: any;
  let notificationsService: any;
  let service: FavoritosService;

  const CLIENTE_ID = 'cliente-1';
  const TITULAR_ID = 'titular-1';
  const EMP_ID = 'emp-1';
  const PROD_ID = 'prod-1';

  beforeEach(() => {
    empFavRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((v: any) => v),
      save: vi.fn(async (v: any) => ({
        id: 'fav-emp-1',
        fechaCreacion: new Date('2026-04-01T10:00:00Z'),
        ...v,
      })),
    };
    prodFavRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((v: any) => v),
      save: vi.fn(async (v: any) => ({
        id: 'fav-prod-1',
        fechaCreacion: new Date('2026-04-01T10:00:00Z'),
        ...v,
      })),
    };
    empRepo = {
      findOne: vi.fn(),
    };
    prodRepo = {
      findOne: vi.fn(),
    };
    notificationsService = {
      enviarAUsuario: vi
        .fn()
        .mockResolvedValue({ enviados: 1, fallidos: 0, desactivados: 0, modo: 'mock' }),
    };

    service = new FavoritosService(
      empFavRepo,
      prodFavRepo,
      empRepo,
      prodRepo,
      notificationsService,
    );
  });

  it('notifica al titular cuando otro usuario marca su tienda como favorita', async () => {
    empRepo.findOne.mockResolvedValueOnce({
      id: EMP_ID,
      usuarioId: TITULAR_ID,
      nombre: 'Café Andino',
      slug: 'cafe-andino',
      estado: EstadoEmprendimiento.ACTIVO,
      categoria: { nombre: 'Alimentos' },
      imagenes: [],
    });

    await service.agregarEmprendimiento(CLIENTE_ID, EMP_ID);

    expect(notificationsService.enviarAUsuario).toHaveBeenCalledWith(TITULAR_ID, {
      tipo: TipoNotificacion.NUEVO_FAVORITO,
      title: '¡Nuevo favorito!',
      body: 'A alguien le gustó tu tienda Café Andino',
      data: {
        tipo: TipoNotificacion.NUEVO_FAVORITO,
        emprendimientoId: EMP_ID,
      },
    });
  });

  it('no notifica cuando el propio titular marca su tienda como favorita', async () => {
    empRepo.findOne.mockResolvedValueOnce({
      id: EMP_ID,
      usuarioId: TITULAR_ID,
      nombre: 'Café Andino',
      slug: 'cafe-andino',
      estado: EstadoEmprendimiento.ACTIVO,
      categoria: null,
      imagenes: [],
    });

    await service.agregarEmprendimiento(TITULAR_ID, EMP_ID);

    expect(notificationsService.enviarAUsuario).not.toHaveBeenCalled();
  });

  it('notifica al titular cuando otro usuario marca su producto como favorito', async () => {
    prodRepo.findOne.mockResolvedValueOnce({
      id: PROD_ID,
      emprendimientoId: EMP_ID,
      nombre: 'Café Molido 500g',
      estado: EstadoRegistro.ACTIVO,
      emprendimiento: {
        id: EMP_ID,
        usuarioId: TITULAR_ID,
        nombre: 'Café Andino',
        estado: EstadoEmprendimiento.ACTIVO,
      },
      categoria: { nombre: 'Bebidas' },
      imagenes: [],
    });

    await service.agregarProducto(CLIENTE_ID, PROD_ID);

    expect(notificationsService.enviarAUsuario).toHaveBeenCalledWith(TITULAR_ID, {
      tipo: TipoNotificacion.NUEVO_FAVORITO,
      title: '¡Producto en favoritos!',
      body: 'A alguien le gustó tu producto Café Molido 500g',
      data: {
        tipo: TipoNotificacion.NUEVO_FAVORITO,
        emprendimientoId: EMP_ID,
        productoId: PROD_ID,
      },
    });
  });

  it('no notifica cuando el propio titular marca su producto como favorito', async () => {
    prodRepo.findOne.mockResolvedValueOnce({
      id: PROD_ID,
      emprendimientoId: EMP_ID,
      nombre: 'Café Molido 500g',
      estado: EstadoRegistro.ACTIVO,
      emprendimiento: {
        id: EMP_ID,
        usuarioId: TITULAR_ID,
        nombre: 'Café Andino',
        estado: EstadoEmprendimiento.ACTIVO,
      },
      categoria: null,
      imagenes: [],
    });

    await service.agregarProducto(TITULAR_ID, PROD_ID);

    expect(notificationsService.enviarAUsuario).not.toHaveBeenCalled();
  });

  it('no falla el guardado del favorito si el envío push lanza un error', async () => {
    notificationsService.enviarAUsuario.mockRejectedValueOnce(new Error('FCM down'));
    empRepo.findOne.mockResolvedValueOnce({
      id: EMP_ID,
      usuarioId: TITULAR_ID,
      nombre: 'Café Andino',
      slug: 'cafe-andino',
      estado: EstadoEmprendimiento.ACTIVO,
      categoria: null,
      imagenes: [],
    });

    const res = await service.agregarEmprendimiento(CLIENTE_ID, EMP_ID);
    expect(res.emprendimientoId).toBe(EMP_ID);
  });
});
