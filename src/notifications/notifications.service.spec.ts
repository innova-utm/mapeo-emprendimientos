import { NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { SeccionNotificacion, TipoNotificacion } from '../common/enums/index.js';
import {
  NotificationsService,
  parsearCuentaServicioFirebase,
  TIPOS_POR_SECCION,
} from './notifications.service.js';

describe('NotificationsService', () => {
  let configService: any;
  let dispositivoRepo: any;
  let notificacionRepo: any;
  let queryBuilder: any;
  let service: NotificationsService;

  beforeEach(() => {
    configService = {
      get: vi.fn((_key: string, fallback = '') => fallback),
    };
    dispositivoRepo = {
      find: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    queryBuilder = {
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([]),
    };
    notificacionRepo = {
      create: vi.fn((v: any) => v),
      save: vi.fn(async (v: any) => v),
      findAndCount: vi.fn().mockResolvedValue([[], 0]),
      findOne: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: vi.fn(() => queryBuilder),
    };
    service = new NotificationsService(configService, dispositivoRepo, notificacionRepo);
  });

  describe('parsearCuentaServicioFirebase', () => {
    const sampleJson = JSON.stringify({
      project_id: 'mi-proyecto',
      client_email: 'firebase@mi-proyecto.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n',
    });

    it('parsea JSON en una línea y normaliza saltos de línea de private_key', () => {
      const sa = parsearCuentaServicioFirebase(sampleJson);
      expect(sa.projectId).toBe('mi-proyecto');
      expect(sa.clientEmail).toBe('firebase@mi-proyecto.iam.gserviceaccount.com');
      expect(sa.privateKey).toContain('\nABC\n');
    });

    it('parsea JSON codificado en Base64', () => {
      const base64 = Buffer.from(sampleJson, 'utf8').toString('base64');
      const sa = parsearCuentaServicioFirebase(base64);
      expect(sa.projectId).toBe('mi-proyecto');
      expect(sa.clientEmail).toBe('firebase@mi-proyecto.iam.gserviceaccount.com');
    });

    it('lanza error si faltan campos requeridos', () => {
      expect(() => parsearCuentaServicioFirebase('{"project_id":"solo"}')).toThrow();
    });
  });

  describe('modo mock y persistencia en historial', () => {
    it('arranca en modo mock sin romper cuando FIREBASE_SERVICE_ACCOUNT_JSON no está configurada', () => {
      service.onModuleInit();
      expect(service.modo).toBe('mock');
    });

    it('persiste la notificación en BD incluso si el usuario no tiene tokens activos', async () => {
      service.onModuleInit();
      dispositivoRepo.find.mockResolvedValueOnce([]);

      const res = await service.enviarAUsuario('user-1', {
        tipo: TipoNotificacion.PEDIDO_NUEVO,
        title: 'Nuevo pedido',
        body: 'Pedido PED-000001',
        data: { tipo: 'pedido_nuevo', pedidoId: 'ped-1' },
      });

      expect(notificacionRepo.save).toHaveBeenCalledWith([
        expect.objectContaining({
          usuarioId: 'user-1',
          tipo: TipoNotificacion.PEDIDO_NUEVO,
          titulo: 'Nuevo pedido',
          cuerpo: 'Pedido PED-000001',
          data: { tipo: 'pedido_nuevo', pedidoId: 'ped-1' },
          leida: false,
        }),
      ]);
      expect(res).toEqual({ enviados: 0, fallidos: 0, desactivados: 0, modo: 'mock' });
    });

    it('simula el envío en consola para todos los dispositivos activos y persiste historial', async () => {
      service.onModuleInit();
      dispositivoRepo.find.mockResolvedValueOnce([
        { id: 'd1', token: 'tok-1' },
        { id: 'd2', token: 'tok-2' },
      ]);

      const res = await service.enviarAUsuario('user-1', {
        title: 'Nuevo pedido',
        body: 'Pedido PED-000001',
        data: { tipo: 'pedido_nuevo', pedidoId: 'ped-1' },
      });

      expect(notificacionRepo.save).toHaveBeenCalledTimes(1);
      expect(res).toEqual({ enviados: 2, fallidos: 0, desactivados: 0, modo: 'mock' });
    });

    it('enviarAUsuarios deduplica usuarios, persiste en lote y envía a todos los tokens activos', async () => {
      service.onModuleInit();
      dispositivoRepo.find.mockResolvedValueOnce([
        { id: 'd1', token: 'tok-1' },
        { id: 'd2', token: 'tok-2' },
      ]);

      const res = await service.enviarAUsuarios(['u1', 'u2', 'u1'], {
        tipo: TipoNotificacion.NUEVO_PRODUCTO,
        title: 'Nuevo producto',
        body: 'Café Orgánico publicó "Café 500g".',
        data: { tipo: 'nuevo_producto', productoId: 'p1', emprendimientoId: 'e1' },
      });

      expect(notificacionRepo.save).toHaveBeenCalledWith([
        expect.objectContaining({ usuarioId: 'u1', tipo: TipoNotificacion.NUEVO_PRODUCTO }),
        expect.objectContaining({ usuarioId: 'u2', tipo: TipoNotificacion.NUEVO_PRODUCTO }),
      ]);
      expect(dispositivoRepo.find).toHaveBeenCalledWith({
        where: { usuarioId: In(['u1', 'u2']), activo: true },
        select: { id: true, token: true },
      });
      expect(res).toEqual({ enviados: 2, fallidos: 0, desactivados: 0, modo: 'mock' });
    });

    it('enviarAUsuarios retorna 0 sin consultar BD si la lista está vacía', async () => {
      service.onModuleInit();
      const res = await service.enviarAUsuarios([], {
        tipo: TipoNotificacion.NUEVO_PRODUCTO,
        title: 'Nada',
        body: 'Nada',
      });
      expect(notificacionRepo.save).not.toHaveBeenCalled();
      expect(dispositivoRepo.find).not.toHaveBeenCalled();
      expect(res).toEqual({ enviados: 0, fallidos: 0, desactivados: 0, modo: 'mock' });
    });
  });

  describe('modo fcm (sendEachForMulticast y limpieza de tokens inválidos)', () => {
    it('envía multicast con android high priority, registra warn por cada token fallido y desactiva tokens inválidos', async () => {
      const sendEachForMulticast = vi.fn().mockResolvedValue({
        successCount: 1,
        failureCount: 2,
        responses: [
          { success: true, messageId: 'msg-1' },
          {
            success: false,
            error: {
              code: 'messaging/registration-token-not-registered',
              message: 'Requested entity was not found.',
            },
          },
          {
            success: false,
            error: {
              code: 'messaging/internal-error',
              message: 'Temporary error',
            },
          },
        ],
      });

      (service as any).modoActual = 'fcm';
      (service as any).messaging = { sendEachForMulticast };
      const warnSpy = vi.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);

      dispositivoRepo.find.mockResolvedValueOnce([
        { id: 'd1', token: 'tok-ok' },
        { id: 'd2', token: 'tok-expirado' },
        { id: 'd3', token: 'tok-temp-err' },
      ]);

      const res = await service.enviarAUsuario('user-1', {
        title: 'Actualización',
        body: 'Tu pedido está confirmado',
        data: {
          tipo: 'pedido_estado',
          pedidoId: 'ped-1',
          estado: 'confirmado',
          intento: 2,
          urgente: true,
          campoNulo: null,
          campoIndefinido: undefined,
        },
      });

      expect(notificacionRepo.save).toHaveBeenCalledTimes(1);
      expect(sendEachForMulticast).toHaveBeenCalledTimes(1);
      expect(sendEachForMulticast).toHaveBeenCalledWith(
        expect.objectContaining({
          tokens: ['tok-ok', 'tok-expirado', 'tok-temp-err'],
          notification: { title: 'Actualización', body: 'Tu pedido está confirmado' },
          data: {
            tipo: 'pedido_estado',
            pedidoId: 'ped-1',
            estado: 'confirmado',
            intento: '2',
            urgente: 'true',
          },
          android: {
            priority: 'high',
            notification: {
              channelId: 'innova_notificaciones',
              sound: 'default',
              defaultVibrateTimings: true,
            },
          },
        }),
      );
      expect(warnSpy).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('messaging/registration-token-not-registered'),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('messaging/internal-error'),
      );
      expect(dispositivoRepo.update).toHaveBeenCalledWith(
        { token: In(['tok-expirado']) },
        { activo: false, fechaActualizacion: expect.any(Date) },
      );
      expect(res).toEqual({ enviados: 1, fallidos: 2, desactivados: 1, modo: 'fcm' });
    });

    it('enviarAUsuarios sanitiza data a strings, descarta null/undefined y envía android.priority high', async () => {
      const sendEachForMulticast = vi.fn().mockResolvedValue({
        successCount: 2,
        failureCount: 0,
        responses: [
          { success: true, messageId: 'msg-1' },
          { success: true, messageId: 'msg-2' },
        ],
      });

      (service as any).modoActual = 'fcm';
      (service as any).messaging = { sendEachForMulticast };

      dispositivoRepo.find.mockResolvedValueOnce([
        { id: 'd1', token: 'tok-1' },
        { id: 'd2', token: 'tok-2' },
      ]);

      const res = await service.enviarAUsuarios(['u1', 'u2'], {
        tipo: TipoNotificacion.NUEVO_PRODUCTO,
        title: 'Nuevo producto',
        body: 'Publicado ahora',
        data: {
          tipo: 'nuevo_producto',
          precio: 12.5,
          destacado: false,
          nulo: null,
          indefinido: undefined,
        },
      });

      expect(sendEachForMulticast).toHaveBeenCalledWith(
        expect.objectContaining({
          tokens: ['tok-1', 'tok-2'],
          data: {
            tipo: 'nuevo_producto',
            precio: '12.5',
            destacado: 'false',
          },
          android: {
            priority: 'high',
            notification: {
              channelId: 'innova_notificaciones',
              sound: 'default',
              defaultVibrateTimings: true,
            },
          },
        }),
      );
      expect(res).toEqual({ enviados: 2, fallidos: 0, desactivados: 0, modo: 'fcm' });
    });

    it('no lanza excepción si FCM falla por red o error inesperado', async () => {
      const sendEachForMulticast = vi.fn().mockRejectedValue(new Error('Network timeout'));
      (service as any).modoActual = 'fcm';
      (service as any).messaging = { sendEachForMulticast };
      dispositivoRepo.find.mockResolvedValueOnce([{ id: 'd1', token: 'tok-1' }]);

      const res = await service.enviarAUsuario('user-1', {
        tipo: TipoNotificacion.PEDIDO_ESTADO,
        title: 'Test',
        body: 'Body',
      });

      expect(res).toEqual({ enviados: 0, fallidos: 1, desactivados: 0, modo: 'fcm' });
    });
  });

  describe('historial, contadores y marcado de leídas', () => {
    it('lista notificaciones paginadas ordenadas de más reciente a más antigua', async () => {
      const fecha = new Date('2026-04-01T10:00:00Z');
      notificacionRepo.findAndCount.mockResolvedValueOnce([
        [
          {
            id: 'n-1',
            usuarioId: 'user-1',
            tipo: TipoNotificacion.PEDIDO_NUEVO,
            titulo: 'Nuevo pedido',
            cuerpo: 'Pedido PED-000001',
            data: { tipo: 'pedido_nuevo', pedidoId: 'p-1' },
            leida: false,
            fechaCreacion: fecha,
          },
        ],
        25,
      ]);

      const res = await service.listarPorUsuario('user-1', { page: 2, limit: 10 });

      expect(notificacionRepo.findAndCount).toHaveBeenCalledWith({
        where: { usuarioId: 'user-1' },
        order: { fechaCreacion: 'DESC' },
        skip: 10,
        take: 10,
      });
      expect(res).toEqual({
        items: [
          {
            id: 'n-1',
            tipo: TipoNotificacion.PEDIDO_NUEVO,
            titulo: 'Nuevo pedido',
            cuerpo: 'Pedido PED-000001',
            data: { tipo: 'pedido_nuevo', pedidoId: 'p-1' },
            leida: false,
            fechaCreacion: fecha,
          },
        ],
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
    });

    it('agrupa correctamente el resumen de no leídas por sección', async () => {
      queryBuilder.getRawMany.mockResolvedValueOnce([
        { tipo: TipoNotificacion.PEDIDO_NUEVO, cantidad: '2' },
        { tipo: TipoNotificacion.PEDIDO_CONFIRMADO, cantidad: '1' },
        { tipo: TipoNotificacion.PEDIDO_ESTADO, cantidad: '3' },
        { tipo: TipoNotificacion.NUEVO_PRODUCTO, cantidad: '4' },
        { tipo: TipoNotificacion.REPORTE_ACTUALIZADO, cantidad: '1' },
        { tipo: TipoNotificacion.EMPRENDIMIENTO_MODERADO, cantidad: '1' },
        { tipo: TipoNotificacion.NUEVA_RESENA, cantidad: '2' },
        { tipo: TipoNotificacion.NUEVO_FAVORITO, cantidad: '3' },
      ]);

      const resumen = await service.obtenerResumenNoLeidas('user-1');

      expect(resumen).toEqual({
        total: 17,
        pedidosRecibidos: 3,
        misPedidos: 3,
        favoritos: 4,
        misReportes: 1,
        miTienda: 6,
      });
    });

    it('marca una notificación específica como leída y lanza 404 si no pertenece al usuario', async () => {
      notificacionRepo.findOne.mockResolvedValueOnce({
        id: 'n-1',
        usuarioId: 'user-1',
        tipo: TipoNotificacion.NUEVA_RESENA,
        titulo: 'Reseña',
        cuerpo: '5/5',
        data: null,
        leida: false,
        fechaCreacion: new Date(),
      });

      const res = await service.marcarComoLeida('user-1', 'n-1');
      expect(notificacionRepo.update).toHaveBeenCalledWith(
        { id: 'n-1', usuarioId: 'user-1' },
        { leida: true },
      );
      expect(res.leida).toBe(true);

      notificacionRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.marcarComoLeida('user-1', 'n-inexistente')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('marca todas las notificaciones como leídas con y sin filtro de sección', async () => {
      notificacionRepo.update.mockResolvedValueOnce({ affected: 5 });
      const todas = await service.marcarTodasComoLeidas('user-1');
      expect(notificacionRepo.update).toHaveBeenCalledWith(
        { usuarioId: 'user-1', leida: false },
        { leida: true },
      );
      expect(todas).toEqual({ actualizadas: 5 });

      notificacionRepo.update.mockResolvedValueOnce({ affected: 2 });
      const miTienda = await service.marcarTodasComoLeidas(
        'user-1',
        SeccionNotificacion.MI_TIENDA,
      );
      expect(notificacionRepo.update).toHaveBeenCalledWith(
        {
          usuarioId: 'user-1',
          leida: false,
          tipo: In(TIPOS_POR_SECCION[SeccionNotificacion.MI_TIENDA]),
        },
        { leida: true },
      );
      expect(miTienda).toEqual({ actualizadas: 2 });
    });
  });
});
