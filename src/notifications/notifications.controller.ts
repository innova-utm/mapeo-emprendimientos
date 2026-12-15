import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, type UsuarioAutenticado } from '../common/auth/index.js';
import {
  ListarNotificacionesQueryDto,
  MarcarTodasLeidasQueryDto,
  MarcarTodasLeidasResponseDto,
  NotificacionResponseDto,
  PaginatedNotificacionesDto,
  ResumenNoLeidasResponseDto,
} from './dto/notificacion.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notificaciones')
@ApiBearerAuth()
@Controller('notificaciones')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar historial paginado de notificaciones del usuario autenticado',
    description: 'Devuelve las notificaciones ordenadas de más reciente a más antigua.',
  })
  @ApiOkResponse({ type: PaginatedNotificacionesDto })
  listar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() query: ListarNotificacionesQueryDto,
  ): Promise<PaginatedNotificacionesDto> {
    return this.notificationsService.listarPorUsuario(usuario.id, query);
  }

  @Get('resumen-no-leidas')
  @ApiOperation({
    summary: 'Obtener conteo de notificaciones no leídas por sección',
    description:
      'Agrupa las notificaciones con `leida = false` para los badges de la app: ' +
      '`pedidosRecibidos` (pedido_nuevo, pedido_confirmado), `misPedidos` (pedido_estado), ' +
      '`favoritos` (nuevo_producto), `misReportes` (reporte_actualizado) y `miTienda` (emprendimiento_moderado, nueva_resena, nuevo_favorito).',
  })
  @ApiOkResponse({ type: ResumenNoLeidasResponseDto })
  resumenNoLeidas(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ResumenNoLeidasResponseDto> {
    return this.notificationsService.obtenerResumenNoLeidas(usuario.id);
  }

  @Patch('leer-todas')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Marcar todas las notificaciones del usuario como leídas',
    description:
      'Acepta opcionalmente `?seccion=pedidosRecibidos|misPedidos|favoritos|misReportes|miTienda` para limpiar solo los badges de una sección.',
  })
  @ApiOkResponse({ type: MarcarTodasLeidasResponseDto })
  marcarTodasComoLeidas(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() query: MarcarTodasLeidasQueryDto,
  ): Promise<MarcarTodasLeidasResponseDto> {
    return this.notificationsService.marcarTodasComoLeidas(usuario.id, query.seccion);
  }

  @Patch(':id/leer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Marcar una notificación específica como leída' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: NotificacionResponseDto })
  @ApiNotFoundResponse({ description: 'Notificación no encontrada' })
  marcarComoLeida(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<NotificacionResponseDto> {
    return this.notificationsService.marcarComoLeida(usuario.id, id);
  }
}
