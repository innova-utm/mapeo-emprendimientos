import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { trimTransform } from './solicitar-codigo.dto.js';

export class CambiarContrasenaAdminDto {
  @ApiProperty({ format: 'password', description: 'Contraseña actual del administrador' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  contrasenaActual: string;

  @ApiProperty({
    format: 'password',
    minLength: 8,
    maxLength: 128,
    example: 'NuevaClaveSegura2026!',
    description: 'Nueva contraseña (mínimo 8 caracteres)',
  })
  @IsString()
  @MinLength(8, { message: 'nuevaContrasena debe tener al menos 8 caracteres' })
  @MaxLength(128)
  nuevaContrasena: string;
}

export class RecuperarContrasenaAdminDto {
  @ApiProperty({ example: 'admin@mapeo.local', maxLength: 255 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(255)
  correo: string;
}

export class RestablecerContrasenaAdminDto {
  @ApiProperty({ example: 'admin@mapeo.local', maxLength: 255 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(255)
  correo: string;

  @ApiProperty({ example: '123456', description: 'Código de recuperación de 6 dígitos' })
  @Transform(trimTransform)
  @Matches(/^\d{6}$/, { message: 'codigo debe tener 6 dígitos' })
  codigo: string;

  @ApiProperty({
    format: 'password',
    minLength: 8,
    maxLength: 128,
    example: 'NuevaClaveSegura2026!',
    description: 'Nueva contraseña (mínimo 8 caracteres)',
  })
  @IsString()
  @MinLength(8, { message: 'nuevaContrasena debe tener al menos 8 caracteres' })
  @MaxLength(128)
  nuevaContrasena: string;
}

export class MensajeAuthDto {
  @ApiProperty({ example: 'Operación completada correctamente.' })
  mensaje: string;
}
