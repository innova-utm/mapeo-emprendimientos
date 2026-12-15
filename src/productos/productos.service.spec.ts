import { BadRequestException } from '@nestjs/common';
import { EstadoEmprendimiento, EstadoRegistro } from '../common/enums/index.js';
import { ProductosService, validarPrecioPresentacion } from './productos.service.js';

describe('validarPrecioPresentacion (RNF-06 / chk_presentaciones_precio)', () => {
  it('exige precio cuando no requiere cotización', () => {
    expect(() => validarPrecioPresentacion(false, undefined)).toThrow(BadRequestException);
    expect(() => validarPrecioPresentacion(false, null)).toThrow(BadRequestException);
  });

  it('rechaza precios negativos', () => {
    expect(() => validarPrecioPresentacion(false, -1)).toThrow(BadRequestException);
    expect(() => validarPrecioPresentacion(true, -0.5)).toThrow(BadRequestException);
  });

  it('acepta precio 0 y normaliza a 2 decimales', () => {
    expect(validarPrecioPresentacion(false, 0)).toBe('0.00');
    expect(validarPrecioPresentacion(false, 5.5)).toBe('5.50');
  });

  it('permite precio nulo cuando requiere cotización', () => {
    expect(validarPrecioPresentacion(true, undefined)).toBeNull();
  });
});

describe('ProductosService.crearPresentacion', () => {
  const EMP = { id: 'emp-1' };
  let presentacionRepo: any;
  let service: ProductosService;

  beforeEach(() => {
    presentacionRepo = {
      create: vi.fn((x: unknown) => x),
      save: vi.fn(async (x: any) => ({ id: 'pr-1', ...x })),
    };
    const productoRepo: any = { findOne: vi.fn().mockResolvedValue({ id: 'prod-1' }) };
    const emprendimientoRepo: any = { findOne: vi.fn().mockResolvedValue(EMP) };
    service = new ProductosService(
      productoRepo,
      presentacionRepo,
      {} as any,
      {} as any,
      emprendimientoRepo,
      {} as any,
      {} as any,
    );
  });

  it('crea presentación con precio y otra a cotizar', async () => {
    const a = await service.crearPresentacion('u', 'prod-1', {
      nombre: '250 g',
      requiereCotizacion: false,
      precio: 4,
    });
    const b = await service.crearPresentacion('u', 'prod-1', {
      nombre: 'Mayorista',
      requiereCotizacion: true,
    });
    expect(a.precio).toBe(4);
    expect(b.precio).toBeNull();
    expect(b.requiereCotizacion).toBe(true);
    expect(a.estado).toBe(EstadoRegistro.ACTIVO);
  });

  it('rechaza sin precio si no requiere cotización', async () => {
    await expect(
      service.crearPresentacion('u', 'prod-1', { nombre: 'x', requiereCotizacion: false }),
    ).rejects.toThrow(BadRequestException);
    expect(presentacionRepo.save).not.toHaveBeenCalled();
  });
});

describe('ProductosService.crear (notificación a favoritos)', () => {
  let productoRepo: any;
  let categoriaRepo: any;
  let emprendimientoRepo: any;
  let favoritoRepo: any;
  let notificationsService: any;
  let service: ProductosService;

  beforeEach(() => {
    productoRepo = {
      create: vi.fn((x: unknown) => x),
      save: vi.fn(async (x: any) => ({ id: 'prod-1', ...x })),
      findOne: vi.fn().mockResolvedValue({
        id: 'prod-1',
        nombre: 'Miel pura',
        descripcion: null,
        estado: EstadoRegistro.ACTIVO,
        categoriaId: 'cat-1',
        categoria: { id: 'cat-1', nombre: 'Alimentos' },
        presentaciones: [],
        imagenes: [],
        fechaCreacion: new Date(),
        fechaActualizacion: null,
      }),
    };
    categoriaRepo = { findOne: vi.fn().mockResolvedValue({ id: 'cat-1', estado: EstadoRegistro.ACTIVO }) };
    emprendimientoRepo = { findOne: vi.fn() };
    favoritoRepo = { find: vi.fn().mockResolvedValue([]) };
    notificationsService = {
      enviarAUsuarios: vi.fn().mockResolvedValue({ enviados: 2, fallidos: 0, desactivados: 0, modo: 'mock' }),
    };

    service = new ProductosService(
      productoRepo,
      {} as any,
      {} as any,
      categoriaRepo,
      emprendimientoRepo,
      {} as any,
      {} as any,
      favoritoRepo,
      notificationsService,
    );
  });

  it('notifica en lote a usuarios con el emprendimiento en favoritos excluyendo al titular cuando está activo', async () => {
    emprendimientoRepo.findOne.mockResolvedValue({
      id: 'emp-1',
      usuarioId: 'titular-1',
      nombre: 'Apiario Sur',
      estado: EstadoEmprendimiento.ACTIVO,
    });
    favoritoRepo.find.mockResolvedValue([
      { usuarioId: 'titular-1' },
      { usuarioId: 'fan-1' },
      { usuarioId: 'fan-2' },
    ]);

    await service.crear('titular-1', {
      categoriaId: 'cat-1',
      nombre: 'Miel pura',
    });

    // Esperar microtask del disparo fire-and-forget.
    await new Promise((resolve) => setImmediate(resolve));

    expect(notificationsService.enviarAUsuarios).toHaveBeenCalledWith(
      ['fan-1', 'fan-2'],
      expect.objectContaining({
        tipo: 'nuevo_producto',
        data: {
          tipo: 'nuevo_producto',
          productoId: 'prod-1',
          emprendimientoId: 'emp-1',
        },
      }),
    );
  });

  it('no notifica si el emprendimiento no está activo', async () => {
    emprendimientoRepo.findOne.mockResolvedValue({
      id: 'emp-1',
      usuarioId: 'titular-1',
      nombre: 'Apiario Sur',
      estado: EstadoEmprendimiento.INACTIVO,
    });

    await service.crear('titular-1', {
      categoriaId: 'cat-1',
      nombre: 'Miel pura',
    });
    await new Promise((resolve) => setImmediate(resolve));

    expect(favoritoRepo.find).not.toHaveBeenCalled();
    expect(notificationsService.enviarAUsuarios).not.toHaveBeenCalled();
  });
});
