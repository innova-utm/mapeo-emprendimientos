import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { SeccionNotificacion, TipoNotificacion } from '../../common/enums/index.js';

export class ListarNotificacionesQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}

export class MarcarTodasLeidasQueryDto {
  @ApiPropertyOptional({
    enum: SeccionNotificacion,
    description:
      'Si se especifica, marca como leídas únicamente las notificaciones de esa sección de la app.',
  })
  @IsOptional()
  @IsEnum(SeccionNotificacion)
  seccion?: SeccionNotificacion;
}

export class NotificacionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: TipoNotificacion, example: TipoNotificacion.PEDIDO_NUEVO })
  tipo: TipoNotificacion;

  @ApiProperty({ example: 'Nuevo pedido recibido' })
  titulo: string;

  @ApiProperty({ example: 'Pedido PED-000001 en Café Andino (2 unidades · $11.00).' })
  cuerpo: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    nullable: true,
    example: { tipo: 'pedido_nuevo', pedidoId: '00000000-0000-0000-0000-000000000001' },
  })
  data: Record<string, string> | null;

  @ApiProperty({ example: false })
  leida: boolean;

  @ApiProperty({ example: '2026-04-01T15:00:00.000Z' })
  fechaCreacion: Date;
}

export class PaginatedNotificacionesDto {
  @ApiProperty({ type: [NotificacionResponseDto] })
  items: NotificacionResponseDto[];

  @ApiProperty({ example: 25 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 2 })
  totalPages: number;
}

export class ResumenNoLeidasResponseDto {
  @ApiProperty({ example: 5, description: 'Total de notificaciones no leídas' })
  total: number;

  @ApiProperty({
    example: 2,
    description: 'Notificaciones no leídas de pedidos recibidos (pedido_nuevo, pedido_confirmado)',
  })
  pedidosRecibidos: number;

  @ApiProperty({
    example: 1,
    description: 'Notificaciones no leídas de mis pedidos (pedido_estado)',
  })
  misPedidos: number;

  @ApiProperty({
    example: 1,
    description: 'Notificaciones no leídas de favoritos (nuevo_producto)',
  })
  favoritos: number;

  @ApiProperty({
    example: 0,
    description: 'Notificaciones no leídas de mis reportes (reporte_actualizado)',
  })
  misReportes: number;

  @ApiProperty({
    example: 1,
    description:
      'Notificaciones no leídas de mi tienda (emprendimiento_moderado, nueva_resena, nuevo_favorito)',
  })
  miTienda: number;
}

export class MarcarTodasLeidasResponseDto {
  @ApiProperty({ example: 4, description: 'Cantidad de notificaciones marcadas como leídas' })
  actualizadas: number;
}
