import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';
import { TELEFONO_E164, trimTransform } from '../../auth/dto/solicitar-codigo.dto.js';

export class VerificacionCorreoSolicitadaDto {
  @ApiProperty({ example: 900, description: 'Segundos hasta que expire el código' })
  expiraEnSegundos: number;

  @ApiProperty({ description: 'Fecha/hora UTC de expiración del código' })
  fechaExpiracion: Date;

  @ApiProperty({ example: 'Enviamos un código de verificación a tu correo electrónico.' })
  mensaje: string;
}

export class ConfirmarCorreoDto {
  @ApiProperty({ example: '123456', description: 'Código de verificación de 6 dígitos' })
  @Transform(trimTransform)
  @Matches(/^\d{6}$/, { message: 'codigo debe tener 6 dígitos' })
  codigo: string;
}

export class SolicitarCambioTelefonoDto {
  @ApiProperty({ example: '+593991234567', description: 'Nuevo teléfono en formato E.164' })
  @Transform(trimTransform)
  @Matches(TELEFONO_E164, {
    message: 'nuevoTelefono debe estar en formato E.164 (ej. +593991234567)',
  })
  nuevoTelefono: string;
}

export class CambioTelefonoSolicitadoDto {
  @ApiProperty({ example: 600, description: 'Segundos hasta que expire el código OTP' })
  expiraEnSegundos: number;

  @ApiProperty({ description: 'Fecha/hora UTC de expiración del código OTP' })
  fechaExpiracion: Date;

  @ApiProperty({
    example:
      'https://wa.me/593999999999?text=Mi%20c%C3%B3digo%20de%20verificaci%C3%B3n%20es%20123456',
    description: 'Enlace wa.me de verificación inversa por WhatsApp',
  })
  whatsappUrl: string;

  @ApiProperty({
    example: 'Envía el mensaje prellenado por WhatsApp para confirmar tu nuevo número.',
  })
  mensaje: string;
}

export class ConfirmarCambioTelefonoDto {
  @ApiProperty({ example: '+593991234567', description: 'Nuevo teléfono en formato E.164' })
  @Transform(trimTransform)
  @Matches(TELEFONO_E164, {
    message: 'nuevoTelefono debe estar en formato E.164 (ej. +593991234567)',
  })
  nuevoTelefono: string;

  @ApiProperty({ example: '123456', description: 'Código OTP de 6 dígitos' })
  @Transform(trimTransform)
  @Matches(/^\d{6}$/, { message: 'codigo debe tener 6 dígitos' })
  codigo: string;
}

export class CuentaEliminadaResponseDto {
  @ApiProperty({ example: 'Tu cuenta ha sido eliminada correctamente.' })
  mensaje: string;
}
