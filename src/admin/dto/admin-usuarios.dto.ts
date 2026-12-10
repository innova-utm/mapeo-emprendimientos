import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TELEFONO_E164, trimTransform } from '../../auth/dto/solicitar-codigo.dto.js';
import { ROLES, type NombreRol } from '../../common/auth/index.js';
import { EstadoUsuario } from '../../common/enums/index.js';

export const ESTADOS_FILTRO_USUARIO = [
  EstadoUsuario.ACTIVO,
  EstadoUsuario.SUSPENDIDO,
  EstadoUsuario.INACTIVO,
  'eliminado',
] as const;

export type EstadoFiltroUsuario = (typeof ESTADOS_FILTRO_USUARIO)[number];

export class ListarUsuariosAdminQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 12, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 12;

  @ApiPropertyOptional({
    enum: ROLES,
    description: 'Filtrar por rol: consumidor, emprendedor o administrador',
  })
  @IsOptional()
  @IsIn(ROLES)
  rol?: NombreRol;

  @ApiPropertyOptional({
    enum: ESTADOS_FILTRO_USUARIO,
    description:
      'Filtrar por estado: activo, suspendido, inactivo o eliminado (alias de inactivo en BD)',
  })
  @IsOptional()
  @IsIn(ESTADOS_FILTRO_USUARIO)
  estado?: EstadoFiltroUsuario;

  @ApiPropertyOptional({
    example: 'maria',
    maxLength: 100,
    description: 'Búsqueda parcial por nombre, apellido, correo o teléfono',
  })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class CrearAdministradorDto {
  @ApiProperty({ example: 'Carlos', maxLength: 100 })
  @Transform(trimTransform)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombres: string;

  @ApiProperty({ example: 'Mendoza', maxLength: 100 })
  @Transform(trimTransform)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  apellidos: string;

  @ApiProperty({ example: 'carlos.admin@mapeo.local', maxLength: 255 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(255)
  correo: string;

  @ApiProperty({ example: '+593991112233', description: 'Teléfono en formato E.164' })
  @Transform(trimTransform)
  @Matches(TELEFONO_E164, { message: 'telefono debe estar en formato E.164 (ej. +593991112233)' })
  telefono: string;

  @ApiProperty({
    format: 'password',
    minLength: 8,
    maxLength: 128,
    example: 'AdminSeguro2026!',
  })
  @IsString()
  @MinLength(8, { message: 'contrasena debe tener al menos 8 caracteres' })
  @MaxLength(128)
  contrasena: string;
}

export class ActualizarEstadoUsuarioAdminDto {
  @ApiProperty({
    enum: [EstadoUsuario.ACTIVO, EstadoUsuario.SUSPENDIDO],
    example: EstadoUsuario.SUSPENDIDO,
    description: 'Nuevo estado operativo de la cuenta (activo o suspendido)',
  })
  @IsIn([EstadoUsuario.ACTIVO, EstadoUsuario.SUSPENDIDO])
  estado: EstadoUsuario.ACTIVO | EstadoUsuario.SUSPENDIDO;
}

export class UsuarioAdminItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'María' })
  nombres: string;

  @ApiProperty({ example: 'Pérez' })
  apellidos: string;

  @ApiProperty({ example: '+593991234567' })
  telefono: string;

  @ApiProperty()
  telefonoVerificado: boolean;

  @ApiProperty({ type: String, nullable: true, example: 'maria@correo.com' })
  correo: string | null;

  @ApiProperty()
  correoVerificado: boolean;

  @ApiProperty({ enum: EstadoUsuario })
  estado: EstadoUsuario;

  @ApiProperty({ example: 'consumidor', enum: ROLES })
  rol: string;

  @ApiProperty()
  fechaCreacion: Date;

  @ApiProperty({ type: Date, nullable: true })
  fechaActualizacion: Date | null;
}

export class PaginatedUsuariosAdminDto {
  @ApiProperty({ type: [UsuarioAdminItemDto] })
  items: UsuarioAdminItemDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
