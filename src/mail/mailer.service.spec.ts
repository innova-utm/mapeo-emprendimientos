import { ServiceUnavailableException } from '@nestjs/common';
import { MailerService } from './mailer.service.js';

describe('MailerService', () => {
  const crearConfig = (overrides: Record<string, unknown> = {}) => {
    const mapa: Record<string, unknown> = {
      'app.mailProvider': 'mock',
      'app.mailFrom': 'no-reply@mapeo.local',
      'app.mailFromName': 'Plataforma de Emprendimientos',
      'app.mailApiKey': '',
      'app.mailSmtpHost': '',
      ...overrides,
    };
    return {
      get: (key: string, fallback?: unknown) => (key in mapa ? mapa[key] : fallback),
    } as any;
  };

  it('usa proveedor mock por defecto e imprime destinatario, asunto y código en consola', async () => {
    const service = new MailerService(crearConfig());
    const logSpy = vi.spyOn((service as any).logger, 'log').mockImplementation(() => undefined);

    expect(service.proveedor).toBe('mock');
    await service.enviarCodigoRecuperacionAdmin('admin@mapeo.local', '654321', 15);

    expect(logSpy).toHaveBeenCalledTimes(1);
    const salida = String(logSpy.mock.calls[0][0]);
    expect(salida).toContain('admin@mapeo.local');
    expect(salida).toContain('654321');
    expect(salida).toContain('recuperación');
  });

  it('envía código de verificación de correo en modo mock', async () => {
    const service = new MailerService(crearConfig());
    const logSpy = vi.spyOn((service as any).logger, 'log').mockImplementation(() => undefined);

    await service.enviarCodigoVerificacionCorreo('maria@correo.com', '112233', 15);

    expect(logSpy).toHaveBeenCalledTimes(1);
    const salida = String(logSpy.mock.calls[0][0]);
    expect(salida).toContain('maria@correo.com');
    expect(salida).toContain('112233');
  });

  it('falla de forma controlada si MAIL_PROVIDER=resend y falta MAIL_API_KEY', async () => {
    const service = new MailerService(crearConfig({ 'app.mailProvider': 'resend' }));

    await expect(
      service.enviarCorreo({
        destinatario: 'test@mapeo.local',
        asunto: 'Prueba',
        texto: 'Hola',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
