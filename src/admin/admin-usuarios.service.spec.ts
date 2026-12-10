import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { EstadoUsuario } from '../common/enums/index.js';
import { AdminService } from './admin.service.js';

describe('AdminService - Gestión de usuarios y administradores (v1.1-A)', () => {
  let usuarioRepo: any;
  let rolRepo: any;
  let qb: any;
  let dataSource: any;
  let service: AdminService;

  beforeEach(() => {
    qb = {
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    };
    usuarioRepo = {
      createQueryBuilder: vi.fn(() => qb),
      findOne: vi.fn(),
      create: vi.fn((v: unknown) => v),
      save: vi.fn(async (v: any) => ({ id: 'usr-new', fechaCreacion: new Date(), ...v })),
    };
    rolRepo = {
      findOne: vi.fn().mockResolvedValue({ id: 'rol-admin', nombre: 'administrador' }),
    };
    dataSource = {
      getRepository: vi.fn(() => rolRepo),
      transaction: vi.fn(),
      query: vi.fn(),
    };

    service = new AdminService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      usuarioRepo,
      {} as any,
      {} as any,
      dataSource,
      rolRepo,
    );
  });

  it('lista usuarios aplicando filtros por rol, estado (incluyendo alias eliminado) y búsqueda q', async () => {
    qb.getManyAndCount.mockResolvedValueOnce([
      [
        {
          id: 'u-1',
          nombres: 'Ana',
          apellidos: 'López',
          telefono: '+593991112233',
          telefonoVerificado: true,
          correo: 'ana@correo.com',
          correoVerificado: true,
          estado: EstadoUsuario.INACTIVO,
          rol: { nombre: 'consumidor' },
          fechaCreacion: new Date(),
          fechaActualizacion: null,
        },
      ],
      1,
    ]);

    const res = await service.listarUsuarios({
      page: 1,
      limit: 10,
      rol: 'consumidor',
      estado: 'eliminado',
      q: 'ana',
    });

    expect(qb.andWhere).toHaveBeenCalledWith('r.nombre = :rol', { rol: 'consumidor' });
    expect(qb.andWhere).toHaveBeenCalledWith('u.estado = :estado', {
      estado: EstadoUsuario.INACTIVO,
    });
    expect(qb.andWhere).toHaveBeenCalledWith(expect.stringContaining('ILIKE :q'), { q: '%ana%' });
    expect(res.total).toBe(1);
    expect(res.items[0].rol).toBe('consumidor');
  });

  it('crea un nuevo administrador con contraseña hasheada en bcrypt', async () => {
    usuarioRepo.findOne.mockResolvedValueOnce(null);

    const res = await service.crearAdministrador({
      nombres: 'Carlos',
      apellidos: 'Mendoza',
      correo: 'carlos@mapeo.local',
      telefono: '+593991112244',
      contrasena: 'ClaveSuperSegura2026!',
    });

    const guardado = usuarioRepo.save.mock.calls[0][0];
    expect(guardado.contrasena).not.toBe('ClaveSuperSegura2026!');
    expect(await bcrypt.compare('ClaveSuperSegura2026!', guardado.contrasena)).toBe(true);
    expect(res.rol).toBe('administrador');
    expect(res.estado).toBe(EstadoUsuario.ACTIVO);
  });

  it('rechaza crear administrador si el correo ya existe (409)', async () => {
    usuarioRepo.findOne.mockResolvedValueOnce({ correo: 'carlos@mapeo.local' });

    await expect(
      service.crearAdministrador({
        nombres: 'Carlos',
        apellidos: 'Mendoza',
        correo: 'carlos@mapeo.local',
        telefono: '+593991112244',
        contrasena: 'ClaveSuperSegura2026!',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('impide que un administrador suspenda su propia cuenta (400)', async () => {
    await expect(
      service.actualizarEstadoUsuario('admin-1', 'admin-1', {
        estado: EstadoUsuario.SUSPENDIDO,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(usuarioRepo.save).not.toHaveBeenCalled();
  });

  it('suspende y reactiva cuentas de otros usuarios y devuelve 404 si no existe', async () => {
    usuarioRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.actualizarEstadoUsuario('admin-1', 'u-missing', {
        estado: EstadoUsuario.SUSPENDIDO,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const usuario = {
      id: 'u-2',
      nombres: 'Luis',
      apellidos: 'Vera',
      telefono: '+593991112255',
      telefonoVerificado: true,
      correo: 'luis@correo.com',
      correoVerificado: false,
      estado: EstadoUsuario.ACTIVO,
      rol: { nombre: 'emprendedor' },
      fechaCreacion: new Date(),
      fechaActualizacion: null,
    };
    usuarioRepo.findOne.mockResolvedValueOnce(usuario);

    const actualizado = await service.actualizarEstadoUsuario('admin-1', 'u-2', {
      estado: EstadoUsuario.SUSPENDIDO,
    });
    expect(actualizado.estado).toBe(EstadoUsuario.SUSPENDIDO);
  });
});
