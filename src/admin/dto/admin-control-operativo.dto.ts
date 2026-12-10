import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimTransform } from '../../auth/dto/solicitar-codigo.dto.js';
import {
  EstadoEmprendimiento,
  EstadoPedido,
  EstadoRegistro,
  EstadoUsuario,
} from '../../common/enums/index.js';
import {
  CategoriaResumenDto,
  ImagenEmprendimientoResponseDto,
  RedSocialResponseDto,
  UbicacionResumenDto,
} from '../../emprendimientos/dto/emprendimiento-response.dto.js';
import { ReporteAdminResponseDto } from './admin-response.dto.js';

// =============================================================================
// Query DTOs - Catálogos y Documentos Legales (v1.1-B)
// =============================================================================

export class ListarCategoriasAdminQueryDto {
  @ApiPropertyOptional({
    enum: EstadoRegistro,
    description: 'Filtrar categorías por estado (activo o inactivo). Si se omite, devuelve todas.',
  })
  @IsOptional()
  @IsEnum(EstadoRegistro)
  estado?: EstadoRegistro;
}

export class ListarDocumentosLegalesAdminQueryDto {
  @ApiPropertyOptional({
    enum: EstadoRegistro,
    description: 'Filtrar documentos por estado (activo o inactivo). Si se omite, devuelve todos.',
  })
  @IsOptional()
  @IsEnum(EstadoRegistro)
  estado?: EstadoRegistro;

  @ApiPropertyOptional({
    example: 'terminos',
    maxLength: 50,
    description: 'Filtrar documentos por tipo exacto (ej. terminos, privacidad)',
  })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(50)
  tipo?: string;
}

// =============================================================================
// Response DTOs - Detalle Completo de Emprendimiento para Moderación (v1.1-B)
// =============================================================================

export class TitularEmprendimientoAdminDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Ana' })
  nombres: string;

  @ApiProperty({ example: 'Gómez' })
  apellidos: string;

  @ApiProperty({ example: 'Ana Gómez' })
  nombreCompleto: string;

  @ApiProperty({ example: '+593991234567' })
  telefono: string;

  @ApiProperty({ type: String, nullable: true, example: 'ana.gomez@correo.com' })
  correo: string | null;

  @ApiProperty({ enum: EstadoUsuario })
  estado: EstadoUsuario;
}

export class ConteoProductosAdminDto {
  @ApiProperty({ example: 14 })
  activos: number;

  @ApiProperty({ example: 3 })
  inactivos: number;

  @ApiProperty({ example: 17 })
  total: number;
}

export class EmprendimientoAdminDetalleDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Café Manabí de Altura' })
  nombre: string;

  @ApiProperty({ example: 'cafe-manabi-de-altura' })
  slug: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  descripcion: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  historia: string | null;

  @ApiProperty({ example: '+593991234567' })
  telefonoWhatsapp: string;

  @ApiProperty({ enum: EstadoEmprendimiento })
  estado: EstadoEmprendimiento;

  @ApiProperty({ type: CategoriaResumenDto })
  categoria: CategoriaResumenDto;

  @ApiProperty({ type: TitularEmprendimientoAdminDto })
  titular: TitularEmprendimientoAdminDto;

  @ApiPropertyOptional({ type: String, nullable: true })
  imagenPrincipal: string | null;

  @ApiProperty({ type: [ImagenEmprendimientoResponseDto] })
  imagenes: ImagenEmprendimientoResponseDto[];

  @ApiProperty({ type: [RedSocialResponseDto] })
  redesSociales: RedSocialResponseDto[];

  @ApiProperty({ type: [UbicacionResumenDto] })
  ubicaciones: UbicacionResumenDto[];

  @ApiProperty({ type: ConteoProductosAdminDto })
  conteoProductos: ConteoProductosAdminDto;

  @ApiProperty({
    example: 4.75,
    description: 'Calificación promedio calculada únicamente con reseñas activas',
  })
  calificacionPromedio: number;

  @ApiProperty({
    example: 12,
    description: 'Total de reseñas activas visibles públicamente',
  })
  totalResenas: number;

  @ApiProperty({ type: [ReporteAdminResponseDto] })
  ultimosReportes: ReporteAdminResponseDto[];

  @ApiProperty()
  fechaCreacion: Date;

  @ApiPropertyOptional({ type: Date, nullable: true })
  fechaActualizacion: Date | null;
}

// =============================================================================
// Response DTOs - Detalle de Pedido para Auditoría de Reportes (v1.1-B)
// =============================================================================

export class CompradorPedidoAdminDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Juan' })
  nombres: string;

  @ApiProperty({ example: 'Pérez' })
  apellidos: string;

  @ApiProperty({ example: 'Juan Pérez' })
  nombreCompleto: string;

  @ApiProperty({ example: '+593991234567' })
  telefono: string;

  @ApiProperty({ type: String, nullable: true, example: 'juan.perez@correo.com' })
  correo: string | null;
}

export class EmprendimientoPedidoAdminDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Café Manabí de Altura' })
  nombreSnapshot: string;

  @ApiProperty({ example: '+593991234567' })
  whatsappSnapshot: string;

  @ApiProperty({ example: 'Café Manabí de Altura' })
  nombreActual: string;

  @ApiProperty({ example: 'cafe-manabi-de-altura' })
  slug: string;

  @ApiProperty({ enum: EstadoEmprendimiento })
  estado: EstadoEmprendimiento;
}

export class DetallePedidoItemAdminDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  presentacionId: string | null;

  @ApiProperty({ example: 'Café Tostado Orgánico' })
  nombreProducto: string;

  @ApiProperty({ example: 'Funda 500g' })
  nombrePresentacion: string;

  @ApiProperty({ example: false })
  requiereCotizacion: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 8.5 })
  precioUnitario: number | null;

  @ApiProperty({ example: 2 })
  cantidad: number;
}

export class PedidoAdminDetalleDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'PED-000001' })
  codigoPedido: string;

  @ApiProperty({ enum: EstadoPedido })
  estado: EstadoPedido;

  @ApiProperty({ type: CompradorPedidoAdminDto })
  comprador: CompradorPedidoAdminDto;

  @ApiProperty({ type: EmprendimientoPedidoAdminDto })
  emprendimiento: EmprendimientoPedidoAdminDto;

  @ApiPropertyOptional({ type: String, nullable: true })
  notaComprador: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 17.0,
    description: 'Total referencial en USD; null si todos los ítems requieren cotización',
  })
  totalReferencial: number | null;

  @ApiProperty({ example: false })
  tieneItemsPorCotizar: boolean;

  @ApiProperty({ example: true })
  compradorConfirmoRecepcion: boolean;

  @ApiPropertyOptional({ type: Date, nullable: true })
  fechaConfirmacionComprador: Date | null;

  @ApiProperty({ type: [DetallePedidoItemAdminDto] })
  detalles: DetallePedidoItemAdminDto[];

  @ApiProperty()
  fechaCreacion: Date;

  @ApiPropertyOptional({ type: Date, nullable: true })
  fechaActualizacion: Date | null;
}

// =============================================================================
// DTOs - Moderación de Reseñas (v1.1-B)
// =============================================================================

export class ListarResenasAdminQueryDto {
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

  @ApiPropertyOptional({ format: 'uuid', description: 'Filtrar reseñas por emprendimiento' })
  @IsOptional()
  @IsUUID('all')
  emprendimientoId?: string;

  @ApiPropertyOptional({
    enum: EstadoRegistro,
    description: 'Filtrar reseñas por estado (activo = visible, inactivo = oculta)',
  })
  @IsOptional()
  @IsEnum(EstadoRegistro)
  estado?: EstadoRegistro;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    description: 'Filtrar reseñas por calificación exacta (1 a 5 estrellas)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  calificacion?: number;
}

export class ActualizarEstadoResenaAdminDto {
  @ApiProperty({
    enum: EstadoRegistro,
    example: EstadoRegistro.INACTIVO,
    description: 'Nuevo estado de la reseña: inactivo (oculta) o activo (restaurada)',
  })
  @IsEnum(EstadoRegistro)
  estado: EstadoRegistro;

  @ApiPropertyOptional({
    example: 'Contenido ofensivo que incumple políticas UGC.',
    maxLength: 1000,
    description: 'Motivo opcional de la acción de moderación',
  })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(1000)
  motivo?: string;
}

export class ResenaAdminItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  pedidoId: string;

  @ApiProperty({ format: 'uuid' })
  usuarioId: string;

  @ApiProperty({ example: 'Juan Pérez' })
  autorNombre: string;

  @ApiProperty({ format: 'uuid' })
  emprendimientoId: string;

  @ApiProperty({ example: 'Café Manabí de Altura' })
  emprendimientoNombre: string;

  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  valoracion: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  comentario: string | null;

  @ApiProperty({ enum: EstadoRegistro, example: EstadoRegistro.ACTIVO })
  estado: EstadoRegistro;

  @ApiPropertyOptional({ type: String, nullable: true })
  motivoModeracion: string | null;

  @ApiProperty()
  fechaCreacion: Date;

  @ApiPropertyOptional({ type: Date, nullable: true })
  fechaActualizacion: Date | null;
}

export class PaginatedResenasAdminDto {
  @ApiProperty({ type: [ResenaAdminItemDto] })
  items: ResenaAdminItemDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
