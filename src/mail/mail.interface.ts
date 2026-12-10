export type MailProvider = 'mock' | 'resend' | 'brevo' | 'smtp';

export interface EnviarCorreoOpciones {
  /** Dirección de correo electrónico del destinatario. */
  destinatario: string;
  /** Asunto del correo. */
  asunto: string;
  /** Cuerpo en texto plano. */
  texto: string;
  /** Cuerpo opcional en HTML. */
  html?: string;
  /** Código o token opcional (útil para trazabilidad clara en modo mock). */
  codigo?: string;
  /** Propósito del envío (verificación, recuperación, etc.). */
  proposito?: string;
}

export interface MailTransportAdapter {
  readonly nombre: MailProvider;
  enviar(opciones: EnviarCorreoOpciones): Promise<void>;
}
