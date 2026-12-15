import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import {
  CanalVerificacion,
  EstadoEmprendimiento,
  EstadoUsuario,
  PlataformaPush,
  PropositoVerificacion,
} from '../common/enums/index.js';
import { Emprendimiento } from '../emprendimientos/entities/emprendimiento.entity.js';
import { Usuario } from './entities/usuario.entity.js';
import { UsuariosService } from './usuarios.service.js';

describe('UsuariosService - Seguridad, verificación, cambio de teléfono y eliminación (v1.1-A)', () => {
  let usuarioRepo: any;
  let codigoRepo: any;
  let dispositivoPushRepo: any;
  let manager: any;
  let dataSource: any;
  let mailer: any;
  let whatsapp: any;
  let service: UsuariosService;

  const baseUsuario = (overrides: Record<string, unknown> = {}) => ({
    id: '11111111-1111-4111-8111-111111111111',
    nombres: 'María',
    apellidos: 'Pérez',
    telefono: '+593991234567',
    telefonoVerificado: true,
    correo: 'maria@correo.com',
    correoVerificado: false,
    estado: EstadoUsuario.ACTIVO,
    rol: { nombre: 'emprendedor' },
    fechaCreacion: new Date(),
    ...overrides,
  });

  beforeEach(() => {
    usuarioRepo = {
      findOne: vi.fn(),
      save: vi.fn(async (u: unknown) => u),
    };
    codigoRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((x: unknown) => x),
      save: vi.fn(async (x: unknown) => x),
      increment: vi.fn(),
    };
    dispositivoPushRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      findOneOrFail: vi.fn(),
      upsert: vi.fn().mockResolvedValue({ identifiers: [{ id: 'disp-1' }] }),
      create: vi.fn((x: any) => ({
        id: 'disp-1',
        fechaCreacion: new Date(),
        fechaActualizacion: null,
        ...x,
      })),
      save: vi.fn(async (x: unknown) => x),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    manager = {
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      findOne: vi.fn().mockResolvedValue(null),
    };
    dataSource = {
      transaction: vi.fn((cb: any) => cb(manager)),
    };
    mailer = {
      enviarCodigoVerificacionCorreo: vi.fn().mockResolvedValue(undefined),
    };
    whatsapp = {
      enviarCodigo: vi.fn().mockResolvedValue(undefined),
      construirEnlaceVerificacion: vi.fn((c: string) => `https://wa.me/593999999999?text=${c}`),
      estaVerificado: vi.fn().mockReturnValue(true),
    };

    service = new UsuariosService(
      usuarioRepo,
      codigoRepo,
      dispositivoPushRepo,
      dataSource,
      mailer,
      whatsapp,
    );
  });

  describe('verificación de correo electrónico', () => {
    it('solicita verificación y envía código de 6 dígitos vía MailerService', async () => {
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario());

      const res = await service.solicitarVerificacionCorreo(baseUsuario().id);

      expect(res.expiraEnSegundos).toBe(900);
      expect(codigoRepo.save).toHaveBeenCalledTimes(1);
      expect(codigoRepo.save.mock.calls[0][0].canal).toBe(CanalVerificacion.CORREO);
      expect(mailer.enviarCodigoVerificacionCorreo).toHaveBeenCalledWith(
        'maria@correo.com',
        expect.stringMatching(/^\d{6}$/),
        15,
      );
    });

    it('rechaza solicitar verificación si ya está verificado o sin correo', async () => {
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario({ correo: null }));
      await expect(service.solicitarVerificacionCorreo(baseUsuario().id)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario({ correoVerificado: true }));
      await expect(service.solicitarVerificacionCorreo(baseUsuario().id)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('confirma código válido y marca correoVerificado = true', async () => {
      const hash = await bcrypt.hash('246810', 4);
      usuarioRepo.findOne
        .mockResolvedValueOnce(baseUsuario())
        .mockResolvedValueOnce(baseUsuario({ correoVerificado: true }));
      codigoRepo.findOne.mockResolvedValueOnce({
        id: 'cod-mail-1',
        destino: 'maria@correo.com',
        codigoHash: hash,
        intentos: 0,
        fechaExpiracion: new Date(Date.now() + 10 * 60 * 1000),
        fechaUtilizacion: null,
      });

      const perfil = await service.confirmarVerificacionCorreo(baseUsuario().id, {
        codigo: '246810',
      });

      expect(manager.update).toHaveBeenCalledWith(
        Usuario,
        { id: baseUsuario().id },
        { correoVerificado: true },
      );
      expect(perfil.correoVerificado).toBe(true);
    });

    it('resetea correoVerificado = false al cambiar el correo en actualizarPerfil', async () => {
      const u = baseUsuario({ correoVerificado: true });
      usuarioRepo.findOne
        .mockResolvedValueOnce(u)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...u, correo: 'nuevo@correo.com', correoVerificado: false });

      const perfil = await service.actualizarPerfil(u.id, { correo: 'nuevo@correo.com' });

      expect(u.correoVerificado).toBe(false);
      expect(perfil.correoVerificado).toBe(false);
    });
  });

  describe('cambio de número de teléfono verificado', () => {
    it('solicita cambio generando OTP por WhatsApp y devolviendo whatsappUrl', async () => {
      usuarioRepo.findOne
        .mockResolvedValueOnce(baseUsuario())
        .mockResolvedValueOnce(null);

      const res = await service.solicitarCambioTelefono(baseUsuario().id, {
        nuevoTelefono: '+593987654321',
      });

      expect(res.expiraEnSegundos).toBe(600);
      expect(res.whatsappUrl).toContain('https://wa.me/');
      expect(whatsapp.enviarCodigo).toHaveBeenCalledWith(
        '+593987654321',
        expect.stringMatching(/^\d{6}$/),
        PropositoVerificacion.CAMBIO_TELEFONO,
      );
    });

    it('rechaza solicitar cambio si el teléfono pertenece a otro usuario (409)', async () => {
      usuarioRepo.findOne
        .mockResolvedValueOnce(baseUsuario())
        .mockResolvedValueOnce({ id: 'otro-usuario' });

      await expect(
        service.solicitarCambioTelefono(baseUsuario().id, { nuevoTelefono: '+593987654321' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('confirma cambio de teléfono con OTP válido y devuelve perfil actualizado', async () => {
      const hash = await bcrypt.hash('135790', 4);
      usuarioRepo.findOne
        .mockResolvedValueOnce(baseUsuario())
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(baseUsuario({ telefono: '+593987654321', telefonoVerificado: true }));
      codigoRepo.findOne.mockResolvedValueOnce({
        id: 'cod-tel-1',
        destino: '+593987654321',
        codigoHash: hash,
        intentos: 0,
        fechaExpiracion: new Date(Date.now() + 5 * 60 * 1000),
        fechaUtilizacion: null,
      });

      const perfil = await service.confirmarCambioTelefono(baseUsuario().id, {
        nuevoTelefono: '+593987654321',
        codigo: '135790',
      });

      expect(manager.update).toHaveBeenCalledWith(
        Usuario,
        { id: baseUsuario().id },
        { telefono: '+593987654321', telefonoVerificado: true },
      );
      expect(perfil.telefono).toBe('+593987654321');
    });

    it('rechaza confirmación si el código OTP es incorrecto', async () => {
      const hash = await bcrypt.hash('135790', 4);
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario());
      codigoRepo.findOne.mockResolvedValueOnce({
        id: 'cod-tel-1',
        destino: '+593987654321',
        codigoHash: hash,
        intentos: 0,
        fechaExpiracion: new Date(Date.now() + 5 * 60 * 1000),
        fechaUtilizacion: null,
      });

      await expect(
        service.confirmarCambioTelefono(baseUsuario().id, {
          nuevoTelefono: '+593987654321',
          codigo: '000000',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(codigoRepo.increment).toHaveBeenCalledWith({ id: 'cod-tel-1' }, 'intentos', 1);
    });
  });

  describe('eliminación lógica de cuenta (Google Play Store)', () => {
    it('anonimiza al usuario, lo pasa a inactivo y desactiva su emprendimiento', async () => {
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario());
      manager.findOne.mockResolvedValueOnce({
        id: 'emp-1',
        estado: EstadoEmprendimiento.ACTIVO,
      });

      const res = await service.eliminarMiCuenta(baseUsuario().id);

      expect(res.mensaje).toContain('eliminada');
      expect(manager.update).toHaveBeenCalledWith(
        Usuario,
        { id: baseUsuario().id },
        expect.objectContaining({
          estado: EstadoUsuario.INACTIVO,
          correo: null,
          correoVerificado: false,
          telefonoVerificado: false,
          telefono: expect.stringMatching(/^del_/),
        }),
      );
      expect(manager.update).toHaveBeenCalledWith(
        Emprendimiento,
        { id: 'emp-1' },
        { estado: EstadoEmprendimiento.INACTIVO },
      );
    });

    it('impide que un administrador elimine su cuenta por este endpoint', async () => {
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario({ rol: { nombre: 'administrador' } }));

      await expect(service.eliminarMiCuenta(baseUsuario().id)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('dispositivos push (FCM)', () => {
    it('registra un nuevo token FCM mediante upsert atómico por token', async () => {
      const ahora = new Date();
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario());
      dispositivoPushRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'disp-1',
        usuarioId: baseUsuario().id,
        token: 'fcm-token-nuevo',
        plataforma: PlataformaPush.ANDROID,
        activo: true,
        fechaCreacion: ahora,
        fechaActualizacion: ahora,
      });

      const res = await service.registrarDispositivoPush(baseUsuario().id, {
        token: 'fcm-token-nuevo',
        plataforma: PlataformaPush.ANDROID,
      });

      expect(dispositivoPushRepo.upsert).toHaveBeenCalledWith(
        {
          usuarioId: baseUsuario().id,
          token: 'fcm-token-nuevo',
          plataforma: PlataformaPush.ANDROID,
          activo: true,
          fechaActualizacion: expect.any(Date),
        },
        {
          conflictPaths: ['token'],
          skipUpdateIfNoValuesChanged: false,
        },
      );
      expect(dispositivoPushRepo.findOneOrFail).toHaveBeenCalledWith({
        where: { token: 'fcm-token-nuevo' },
      });
      expect(res.activo).toBe(true);
      expect(res.plataforma).toBe(PlataformaPush.ANDROID);
      expect(res.fechaActualizacion).toBeInstanceOf(Date);
    });

    it('reasigna y reactiva un token existente (inactivo o de otro usuario) sin error de duplicado', async () => {
      const fechaCreacion = new Date('2026-01-01T00:00:00Z');
      const fechaActualizacion = new Date();
      usuarioRepo.findOne.mockResolvedValueOnce(baseUsuario());
      dispositivoPushRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'disp-existente',
        usuarioId: baseUsuario().id,
        token: 'fcm-token-existente',
        plataforma: PlataformaPush.WEB,
        activo: true,
        fechaCreacion,
        fechaActualizacion,
      });

      const res = await service.registrarDispositivoPush(baseUsuario().id, {
        token: 'fcm-token-existente',
        plataforma: PlataformaPush.WEB,
      });

      expect(dispositivoPushRepo.upsert).toHaveBeenCalledWith(
        {
          usuarioId: baseUsuario().id,
          token: 'fcm-token-existente',
          plataforma: PlataformaPush.WEB,
          activo: true,
          fechaActualizacion: expect.any(Date),
        },
        {
          conflictPaths: ['token'],
          skipUpdateIfNoValuesChanged: false,
        },
      );
      expect(res.id).toBe('disp-existente');
      expect(res.activo).toBe(true);
      expect(res.plataforma).toBe(PlataformaPush.WEB);
      expect(res.fechaActualizacion).toEqual(fechaActualizacion);
    });

    it('desactiva el token FCM al cerrar sesión', async () => {
      const res = await service.eliminarDispositivoPush(baseUsuario().id, {
        token: 'fcm-token-logout',
      });

      expect(dispositivoPushRepo.update).toHaveBeenCalledWith(
        { usuarioId: baseUsuario().id, token: 'fcm-token-logout', activo: true },
        { activo: false, fechaActualizacion: expect.any(Date) },
      );
      expect(res.mensaje).toContain('desactivado');
    });
  });
});
