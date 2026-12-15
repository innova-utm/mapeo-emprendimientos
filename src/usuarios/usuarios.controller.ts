import { Body, Controller, Delete, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles, type UsuarioAutenticado } from '../common/auth/index.js';
import {
  DispositivoPushEliminadoResponseDto,
  DispositivoPushResponseDto,
  EliminarDispositivoPushDto,
  RegistrarDispositivoPushDto,
} from './dto/dispositivo-push.dto.js';
import {
  CambioTelefonoSolicitadoDto,
  ConfirmarCambioTelefonoDto,
  ConfirmarCorreoDto,
  CuentaEliminadaResponseDto,
  SolicitarCambioTelefonoDto,
  VerificacionCorreoSolicitadaDto,
} from './dto/seguridad-usuario.dto.js';
import { UpdatePerfilDto } from './dto/update-perfil.dto.js';
import { UsuarioPerfilDto } from './dto/usuario-perfil.dto.js';
import { UsuariosService } from './usuarios.service.js';

const LIMITE_ESTRICTO = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('Usuarios')
@ApiBearerAuth()
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Patch('perfil')
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Actualizar perfil básico (RF-AUT-05)',
    description:
      'Actualiza nombres, apellidos y correo opcional del usuario autenticado. El teléfono no se modifica aquí.',
  })
  @ApiOkResponse({ type: UsuarioPerfilDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiConflictResponse({ description: 'El correo ya pertenece a otro usuario' })
  actualizarPerfil(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: UpdatePerfilDto,
  ): Promise<UsuarioPerfilDto> {
    return this.usuariosService.actualizarPerfil(usuario.id, dto);
  }

  // ===========================================================================
  // Verificación de correo electrónico (v1.1-A)
  // ===========================================================================

  @Post('correo/solicitar-verificacion')
  @HttpCode(HttpStatus.OK)
  @Throttle(LIMITE_ESTRICTO)
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Solicitar código de verificación de correo electrónico',
    description:
      'Envía un código de 6 dígitos al correo registrado en el perfil del usuario mediante MailerService (válido 15 min).',
  })
  @ApiOkResponse({ type: VerificacionCorreoSolicitadaDto })
  @ApiBadRequestResponse({ description: 'El usuario no tiene correo registrado o ya está verificado' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  @ApiTooManyRequestsResponse({ description: 'Límite de solicitudes excedido' })
  solicitarVerificacionCorreo(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<VerificacionCorreoSolicitadaDto> {
    return this.usuariosService.solicitarVerificacionCorreo(usuario.id);
  }

  @Post('correo/confirmar')
  @HttpCode(HttpStatus.OK)
  @Throttle(LIMITE_ESTRICTO)
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Confirmar correo electrónico con código de 6 dígitos',
    description:
      'Valida el código enviado al correo registrado y marca `correoVerificado = true`.',
  })
  @ApiOkResponse({ type: UsuarioPerfilDto })
  @ApiBadRequestResponse({ description: 'El usuario no tiene correo registrado' })
  @ApiUnauthorizedResponse({ description: 'Código incorrecto, expirado o ya utilizado' })
  @ApiTooManyRequestsResponse({ description: 'Código bloqueado por demasiados intentos fallidos' })
  confirmarCorreo(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: ConfirmarCorreoDto,
  ): Promise<UsuarioPerfilDto> {
    return this.usuariosService.confirmarVerificacionCorreo(usuario.id, dto);
  }

  // ===========================================================================
  // Cambio de número de teléfono verificado (v1.1-A)
  // ===========================================================================

  @Post('telefono/solicitar-cambio')
  @HttpCode(HttpStatus.OK)
  @Throttle(LIMITE_ESTRICTO)
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Solicitar cambio de número de teléfono verificado (OTP WhatsApp)',
    description:
      'Valida que el nuevo número en formato E.164 no pertenezca a otro usuario y genera un código OTP de 6 dígitos vía WhatsApp.',
  })
  @ApiOkResponse({ type: CambioTelefonoSolicitadoDto })
  @ApiBadRequestResponse({ description: 'El nuevo teléfono es igual al actual o formato inválido' })
  @ApiConflictResponse({ description: 'El teléfono ya pertenece a otro usuario' })
  @ApiTooManyRequestsResponse({ description: 'Límite de solicitudes excedido' })
  solicitarCambioTelefono(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: SolicitarCambioTelefonoDto,
  ): Promise<CambioTelefonoSolicitadoDto> {
    return this.usuariosService.solicitarCambioTelefono(usuario.id, dto);
  }

  @Patch('telefono/confirmar-cambio')
  @Throttle(LIMITE_ESTRICTO)
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Confirmar cambio de número de teléfono con OTP',
    description:
      'Valida el código OTP de 6 dígitos, actualiza el teléfono del usuario y devuelve el perfil actualizado.',
  })
  @ApiOkResponse({ type: UsuarioPerfilDto })
  @ApiUnauthorizedResponse({ description: 'Código incorrecto, expirado o no verificado en WhatsApp' })
  @ApiConflictResponse({ description: 'El teléfono ya pertenece a otro usuario' })
  @ApiTooManyRequestsResponse({ description: 'Código bloqueado por demasiados intentos fallidos' })
  confirmarCambioTelefono(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: ConfirmarCambioTelefonoDto,
  ): Promise<UsuarioPerfilDto> {
    return this.usuariosService.confirmarCambioTelefono(usuario.id, dto);
  }

  // ===========================================================================
  // Eliminación lógica de cuenta (Google Play Store compliance, v1.1-A)
  // ===========================================================================

  @Delete('mi-cuenta')
  @HttpCode(HttpStatus.OK)
  @Roles('consumidor', 'emprendedor')
  @ApiOperation({
    summary: 'Eliminar cuenta propia (borrado lógico seguro)',
    description:
      'Marca la cuenta como inactiva, anonimiza datos sensibles liberando teléfono y correo, revoca refresh tokens y desactiva el emprendimiento propio si existe.',
  })
  @ApiOkResponse({ type: CuentaEliminadaResponseDto })
  @ApiForbiddenResponse({ description: 'Disponible únicamente para consumidores y emprendedores activos' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  eliminarMiCuenta(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<CuentaEliminadaResponseDto> {
    return this.usuariosService.eliminarMiCuenta(usuario.id);
  }

  // ===========================================================================
  // Dispositivos push (FCM multi-dispositivo, v1.2)
  // ===========================================================================

  @Post('dispositivos-push')
  @HttpCode(HttpStatus.OK)
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Registrar o actualizar token de dispositivo push (FCM)',
    description:
      'Registra el token FCM del dispositivo actual para recibir notificaciones push. Si el token ya existía, lo reasigna al usuario autenticado y lo reactiva.',
  })
  @ApiOkResponse({ type: DispositivoPushResponseDto })
  @ApiBadRequestResponse({ description: 'Token o plataforma inválidos' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  registrarDispositivoPush(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: RegistrarDispositivoPushDto,
  ): Promise<DispositivoPushResponseDto> {
    return this.usuariosService.registrarDispositivoPush(usuario.id, dto);
  }

  @Delete('dispositivos-push')
  @HttpCode(HttpStatus.OK)
  @Roles('consumidor', 'emprendedor', 'administrador')
  @ApiOperation({
    summary: 'Desactivar token de dispositivo push al cerrar sesión',
    description:
      'Desactiva el token FCM asociado al usuario autenticado para dejar de recibir notificaciones en este dispositivo.',
  })
  @ApiOkResponse({ type: DispositivoPushEliminadoResponseDto })
  @ApiBadRequestResponse({ description: 'Token inválido' })
  @ApiUnauthorizedResponse({ description: 'Token ausente o inválido' })
  eliminarDispositivoPush(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: EliminarDispositivoPushDto,
  ): Promise<DispositivoPushEliminadoResponseDto> {
    return this.usuariosService.eliminarDispositivoPush(usuario.id, dto);
  }
}
