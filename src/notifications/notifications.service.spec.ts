import { In } from 'typeorm';
import {
  NotificationsService,
  parsearCuentaServicioFirebase,
} from './notifications.service.js';

describe('NotificationsService', () => {
  let configService: any;
  let dispositivoRepo: any;
  let service: NotificationsService;

  beforeEach(() => {
    configService = {
      get: vi.fn((_key: string, fallback = '') => fallback),
    };
    dispositivoRepo = {
      find: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    service = new NotificationsService(configService, dispositivoRepo);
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

  describe('modo mock (desarrollo local)', () => {
    it('arranca en modo mock sin romper cuando FIREBASE_SERVICE_ACCOUNT_JSON no está configurada', () => {
      service.onModuleInit();
      expect(service.modo).toBe('mock');
    });

    it('retorna 0 enviados si el usuario no tiene tokens activos', async () => {
      service.onModuleInit();
      dispositivoRepo.find.mockResolvedValueOnce([]);

      const res = await service.enviarAUsuario('user-1', {
        title: 'Hola',
        body: 'Mundo',
      });

      expect(res).toEqual({ enviados: 0, fallidos: 0, desactivados: 0, modo: 'mock' });
    });

    it('simula el envío en consola para todos los dispositivos activos', async () => {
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

      expect(res).toEqual({ enviados: 2, fallidos: 0, desactivados: 0, modo: 'mock' });
    });
  });

  describe('modo fcm (sendEachForMulticast y limpieza de tokens inválidos)', () => {
    it('envía multicast y desactiva automáticamente tokens no registrados o inválidos', async () => {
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

      dispositivoRepo.find.mockResolvedValueOnce([
        { id: 'd1', token: 'tok-ok' },
        { id: 'd2', token: 'tok-expirado' },
        { id: 'd3', token: 'tok-temp-err' },
      ]);

      const res = await service.enviarAUsuario('user-1', {
        title: 'Actualización',
        body: 'Tu pedido está confirmado',
        data: { tipo: 'pedido_estado', pedidoId: 'ped-1', estado: 'confirmado' },
      });

      expect(sendEachForMulticast).toHaveBeenCalledTimes(1);
      expect(sendEachForMulticast).toHaveBeenCalledWith(
        expect.objectContaining({
          tokens: ['tok-ok', 'tok-expirado', 'tok-temp-err'],
          notification: { title: 'Actualización', body: 'Tu pedido está confirmado' },
          data: { tipo: 'pedido_estado', pedidoId: 'ped-1', estado: 'confirmado' },
        }),
      );
      expect(dispositivoRepo.update).toHaveBeenCalledWith(
        { token: In(['tok-expirado']) },
        { activo: false, fechaActualizacion: expect.any(Date) },
      );
      expect(res).toEqual({ enviados: 1, fallidos: 2, desactivados: 1, modo: 'fcm' });
    });

    it('no lanza excepción si FCM falla por red o error inesperado', async () => {
      const sendEachForMulticast = vi.fn().mockRejectedValue(new Error('Network timeout'));
      (service as any).modoActual = 'fcm';
      (service as any).messaging = { sendEachForMulticast };
      dispositivoRepo.find.mockResolvedValueOnce([{ id: 'd1', token: 'tok-1' }]);

      const res = await service.enviarAUsuario('user-1', {
        title: 'Test',
        body: 'Body',
      });

      expect(res).toEqual({ enviados: 0, fallidos: 1, desactivados: 0, modo: 'fcm' });
    });
  });
});
