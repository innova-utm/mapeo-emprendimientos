import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnviarCorreoOpciones, MailProvider } from './mail.interface.js';

/**
 * Servicio desacoplado de envío de correos electrónicos controlado por MAIL_PROVIDER.
 *
 * - `mock` (por defecto en desarrollo, costo $0): imprime destinatario, asunto y código/token en consola.
 * - `resend`: envía correos vía API REST de Resend usando `fetch` nativo (sin dependencias extra).
 * - `brevo`: envía correos vía API REST v3 de Brevo usando `fetch` nativo.
 * - `smtp`: punto de extensión configurado por variables `MAIL_SMTP_*` para producción.
 */
@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);

  constructor(private readonly configService: ConfigService) {}

  get proveedor(): MailProvider {
    const valor = this.configService.get<string>('app.mailProvider', 'mock').toLowerCase();
    if (valor === 'resend' || valor === 'brevo' || valor === 'smtp') {
      return valor;
    }
    return 'mock';
  }

  async enviarCorreo(opciones: EnviarCorreoOpciones): Promise<void> {
    const proveedor = this.proveedor;

    if (proveedor === 'mock') {
      const lineas = [
        `[MOCK Mail] Destinatario: ${opciones.destinatario}`,
        `[MOCK Mail] Asunto: ${opciones.asunto}`,
      ];
      if (opciones.proposito) {
        lineas.push(`[MOCK Mail] Propósito: ${opciones.proposito}`);
      }
      if (opciones.codigo) {
        lineas.push(`[MOCK Mail] Código/Token: ${opciones.codigo}`);
      }
      lineas.push(`[MOCK Mail] Mensaje: ${opciones.texto}`);
      this.logger.log(lineas.join('\n'));
      return;
    }

    if (proveedor === 'resend') {
      await this.enviarConResend(opciones);
      return;
    }

    if (proveedor === 'brevo') {
      await this.enviarConBrevo(opciones);
      return;
    }

    await this.enviarConSmtp(opciones);
  }

  async enviarCodigoRecuperacionAdmin(
    correo: string,
    codigo: string,
    expiraEnMinutos: number,
  ): Promise<void> {
    await this.enviarCorreo({
      destinatario: correo,
      asunto: 'Código de recuperación de contraseña — Plataforma de Emprendimientos',
      proposito: 'recuperacion_admin',
      codigo,
      texto: `Tu código de recuperación es: ${codigo}. Expira en ${expiraEnMinutos} minutos. Si no solicitaste este cambio, ignora este mensaje.`,
      html: `<p>Tu código de recuperación es: <strong>${codigo}</strong>.</p><p>Expira en ${expiraEnMinutos} minutos. Si no solicitaste este cambio, ignora este mensaje.</p>`,
    });
  }

  async enviarCodigoVerificacionCorreo(
    correo: string,
    codigo: string,
    expiraEnMinutos: number,
  ): Promise<void> {
    await this.enviarCorreo({
      destinatario: correo,
      asunto: 'Verifica tu correo electrónico — Plataforma de Emprendimientos',
      proposito: 'verificacion_correo',
      codigo,
      texto: `Tu código de verificación de correo es: ${codigo}. Expira en ${expiraEnMinutos} minutos.`,
      html: `<p>Tu código de verificación de correo es: <strong>${codigo}</strong>.</p><p>Expira en ${expiraEnMinutos} minutos.</p>`,
    });
  }

  private async enviarConResend(opciones: EnviarCorreoOpciones): Promise<void> {
    const apiKey = this.configService.get<string>('app.mailApiKey', '');
    if (!apiKey) {
      throw new ServiceUnavailableException('MAIL_API_KEY no configurado para proveedor Resend');
    }
    const from = this.formatearRemitente();
    const respuesta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [opciones.destinatario],
        subject: opciones.asunto,
        text: opciones.texto,
        html: opciones.html,
      }),
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      this.logger.error(`Error enviando correo con Resend (${respuesta.status}): ${detalle}`);
      throw new ServiceUnavailableException('No se pudo enviar el correo electrónico');
    }
  }

  private async enviarConBrevo(opciones: EnviarCorreoOpciones): Promise<void> {
    const apiKey = this.configService.get<string>('app.mailApiKey', '');
    if (!apiKey) {
      throw new ServiceUnavailableException('MAIL_API_KEY no configurado para proveedor Brevo');
    }
    const mailFrom = this.configService.get<string>('app.mailFrom', 'no-reply@mapeo.local');
    const mailFromName = this.configService.get<string>(
      'app.mailFromName',
      'Plataforma de Emprendimientos',
    );
    const respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: mailFromName, email: mailFrom },
        to: [{ email: opciones.destinatario }],
        subject: opciones.asunto,
        textContent: opciones.texto,
        htmlContent: opciones.html ?? `<p>${opciones.texto}</p>`,
      }),
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      this.logger.error(`Error enviando correo con Brevo (${respuesta.status}): ${detalle}`);
      throw new ServiceUnavailableException('No se pudo enviar el correo electrónico');
    }
  }

  private async enviarConSmtp(opciones: EnviarCorreoOpciones): Promise<void> {
    const host = this.configService.get<string>('app.mailSmtpHost', '');
    if (!host) {
      throw new ServiceUnavailableException(
        'MAIL_SMTP_HOST no configurado. Configura SMTP o usa MAIL_PROVIDER=resend|brevo|mock.',
      );
    }
    this.logger.warn(
      `Proveedor SMTP seleccionado (${host}) para ${opciones.destinatario}, pero requiere conectar un adaptador SMTP dedicado.`,
    );
    throw new ServiceUnavailableException(
      'Transporte SMTP directo no habilitado en esta compilación. Usa MAIL_PROVIDER=resend, brevo o mock.',
    );
  }

  private formatearRemitente(): string {
    const mailFrom = this.configService.get<string>('app.mailFrom', 'no-reply@mapeo.local');
    const mailFromName = this.configService.get<string>(
      'app.mailFromName',
      'Plataforma de Emprendimientos',
    );
    return `${mailFromName} <${mailFrom}>`;
  }
}
