import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trimTransform } from '../../auth/dto/solicitar-codigo.dto.js';
import { PlataformaPush } from '../../common/enums/index.js';

export class RegistrarDispositivoPushDto {
  @ApiProperty({
    example: 'fcm_token_ejemplo_abc123...',
    description: 'Token de registro de Firebase Cloud Messaging (FCM) del dispositivo',
    maxLength: 4096,
  })
  @Transform(trimTransform)
  @IsString({ message: 'token debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'token es obligatorio' })
  @MaxLength(4096, { message: 'token no puede superar los 4096 caracteres' })
  token: string;

  @ApiProperty({
    enum: PlataformaPush,
    example: PlataformaPush.ANDROID,
    description: 'Plataforma del dispositivo (android, ios o web)',
  })
  @IsEnum(PlataformaPush, {
    message: 'plataforma debe ser uno de los valores permitidos: android, ios, web',
  })
  plataforma: PlataformaPush;
}

export class EliminarDispositivoPushDto {
  @ApiProperty({
    example: 'fcm_token_ejemplo_abc123...',
    description: 'Token FCM del dispositivo que se desactivará al cerrar sesión',
    maxLength: 4096,
  })
  @Transform(trimTransform)
  @IsString({ message: 'token debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'token es obligatorio' })
  @MaxLength(4096, { message: 'token no puede superar los 4096 caracteres' })
  token: string;
}

export class DispositivoPushResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: PlataformaPush, example: PlataformaPush.ANDROID })
  plataforma: PlataformaPush;

  @ApiProperty({ example: true })
  activo: boolean;

  @ApiProperty({ description: 'Fecha/hora UTC de creación' })
  fechaCreacion: Date;

  @ApiPropertyOptional({ nullable: true, description: 'Fecha/hora UTC de última actualización' })
  fechaActualizacion: Date | null;
}

export class DispositivoPushEliminadoResponseDto {
  @ApiProperty({ example: 'Dispositivo push desactivado correctamente.' })
  mensaje: string;
}
