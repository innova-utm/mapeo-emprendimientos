import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { CanalVerificacion, EstadoUsuario, PropositoVerificacion } from '../common/enums/index.js';
import { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AuthService } from './auth.service.js';

const CONFIG: Record<string, unknown> = {
  'app.jwtSecret': 'a'.repeat(40),
  'app.jwtRefreshSecret': 'b'.repeat(40),
  'app.jwtAccessTtl': 900,
  'app.jwtRefreshTtl': 3600,
};

describe('AuthService - Contraseña y recuperación de administrador (v1.1-A)', () => {
  let usuarioRepo: any;
  let codigoRepo: any;
  let manager: any;
  let dataSource: any;
  let mailer: any;
  let service: AuthService;

  beforeEach(() => {
    usuarioRepo = {
      findOne: vi.fn(),
      exists: vi.fn().mockResolvedValue(false),
      save: vi.fn(async (u: unknown) => u),
    };
    codigoRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      save: vi.fn(async (x: unknown) => x),
      create: vi.fn((x: unknown) => x),
      increment: vi.fn(),
    };
    manager = {
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    dataSource = {
      transaction: vi.fn((cb: any) => cb(manager)),
      manager,
    };
    mailer = {
      enviarCodigoRecuperacionAdmin: vi.fn().mockResolvedValue(undefined),
    };
    const config = { get: (k: string) => CONFIG[k], getOrThrow: (k: string) => CONFIG[k] };
    service = new AuthService(
      usuarioRepo,
      codigoRepo,
      {} as any,
      {} as any,
      dataSource,
      new JwtService(),
      config as any,
      {} as any,
      mailer,
    );
  });

  it('cambia la contraseña de un administrador validando la contraseña actual', async () => {
    const hashActual = await bcrypt.hash('ClaveActual123!', 4);
    const admin = {
      id: 'admin-1',
      correo: 'admin@mapeo.local',
      contrasena: hashActual,
      estado: EstadoUsuario.ACTIVO,
      rol: { nombre: 'administrador' },
    };
    usuarioRepo.findOne.mockResolvedValueOnce(admin);

    const res = await service.cambiarContrasenaAdmin('admin-1', {
      contrasenaActual: 'ClaveActual123!',
      nuevaContrasena: 'ClaveNueva456!',
    });

    expect(res.mensaje).toContain('actualizada');
    expect(usuarioRepo.save).toHaveBeenCalledTimes(1);
    expect(await bcrypt.compare('ClaveNueva456!', admin.contrasena)).toBe(true);
  });

  it('rechaza cambio de contraseña si la contraseña actual es incorrecta o igual a la nueva', async () => {
    const hashActual = await bcrypt.hash('ClaveActual123!', 4);
    usuarioRepo.findOne.mockResolvedValue({
      id: 'admin-1',
      contrasena: hashActual,
      estado: EstadoUsuario.ACTIVO,
      rol: { nombre: 'administrador' },
    });

    await expect(
      service.cambiarContrasenaAdmin('admin-1', {
        contrasenaActual: 'Incorrecta!',
        nuevaContrasena: 'ClaveNueva456!',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      service.cambiarContrasenaAdmin('admin-1', {
        contrasenaActual: 'ClaveActual123!',
        nuevaContrasena: 'ClaveActual123!',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recuperarContrasenaAdmin responde 200 genérico si el correo no existe y no envía correo', async () => {
    usuarioRepo.findOne.mockResolvedValueOnce(null);

    const res = await service.recuperarContrasenaAdmin({ correo: 'noexiste@mapeo.local' });

    expect(res.mensaje).toContain('Si el correo corresponde');
    expect(codigoRepo.save).not.toHaveBeenCalled();
    expect(mailer.enviarCodigoRecuperacionAdmin).not.toHaveBeenCalled();
  });

  it('recuperarContrasenaAdmin guarda hash con expiración de 15 min y envía vía MailerService', async () => {
    usuarioRepo.findOne.mockResolvedValueOnce({
      id: 'admin-1',
      correo: 'admin@mapeo.local',
      estado: EstadoUsuario.ACTIVO,
      rol: { nombre: 'administrador' },
    });

    const antes = Date.now();
    await service.recuperarContrasenaAdmin({ correo: 'admin@mapeo.local' });

    expect(codigoRepo.save).toHaveBeenCalledTimes(1);
    const guardado = codigoRepo.save.mock.calls[0][0];
    expect(guardado.canal).toBe(CanalVerificacion.CORREO);
    expect(guardado.proposito).toBe(PropositoVerificacion.RECUPERACION);
    expect(guardado.fechaExpiracion.getTime() - antes).toBeGreaterThanOrEqual(15 * 60 * 1000 - 100);
    expect(mailer.enviarCodigoRecuperacionAdmin).toHaveBeenCalledWith(
      'admin@mapeo.local',
      expect.stringMatching(/^\d{6}$/),
      15,
    );
  });

  it('restablecerContrasenaAdmin actualiza hash, consume código e invalida refresh tokens previos', async () => {
    const hashViejo = await bcrypt.hash('ClaveVieja123!', 4);
    const admin = {
      id: 'admin-1',
      correo: 'admin@mapeo.local',
      contrasena: hashViejo,
      estado: EstadoUsuario.ACTIVO,
      rol: { nombre: 'administrador' },
    };

    // 1. Admin inicia sesión y obtiene refresh token con la contraseña vieja
    usuarioRepo.findOne.mockResolvedValueOnce(admin);
    const tokensPrevios = await service.adminLogin({
      correo: 'admin@mapeo.local',
      contrasena: 'ClaveVieja123!',
    });

    // 2. Restablece contraseña con código válido
    const codigoHash = await bcrypt.hash('987654', 4);
    codigoRepo.findOne.mockResolvedValueOnce({
      id: 'cod-rec-1',
      destino: 'admin@mapeo.local',
      codigoHash,
      intentos: 0,
      fechaExpiracion: new Date(Date.now() + 10 * 60 * 1000),
      fechaUtilizacion: null,
    });
    usuarioRepo.findOne.mockResolvedValueOnce(admin);

    const res = await service.restablecerContrasenaAdmin({
      correo: 'admin@mapeo.local',
      codigo: '987654',
      nuevaContrasena: 'ClaveRestablecida2026!',
    });

    expect(res.mensaje).toContain('restablecida');
    const updateUsuarioCall = manager.update.mock.calls.find((c: any[]) => c[0] === Usuario);
    expect(updateUsuarioCall).toBeDefined();
    const nuevoHash: string = updateUsuarioCall[2].contrasena;
    expect(await bcrypt.compare('ClaveRestablecida2026!', nuevoHash)).toBe(true);

    // 3. El refresh token emitido antes del restablecimiento debe ser rechazado
    usuarioRepo.findOne.mockResolvedValueOnce({
      ...admin,
      contrasena: nuevoHash,
    });
    await expect(service.refresh(tokensPrevios.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
