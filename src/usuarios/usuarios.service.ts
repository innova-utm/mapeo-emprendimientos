import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { randomInt } from 'node:crypto';
import { DataSource, IsNull, MoreThan, Not, Repository } from 'typeorm';
import {
  CanalVerificacion,
  EstadoEmprendimiento,
  EstadoUsuario,
  PropositoVerificacion,
} from '../common/enums/index.js';
import { Emprendimiento } from '../emprendimientos/entities/emprendimiento.entity.js';
import { MailerService } from '../mail/mailer.service.js';
import { WhatsappService } from '../whatsapp/whatsapp.service.js';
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
import { CodigoVerificacion } from './entities/codigo-verificacion.entity.js';
import { DispositivoPush } from './entities/dispositivo-push.entity.js';
import { Usuario } from './entities/usuario.entity.js';

const BCRYPT_ROUNDS = 10;
const MAX_INTENTOS = 5;
const COOLDOWN_MS = 60 * 1000;
const MAX_SOLICITUDES_POR_HORA = 5;
const EXPIRACION_CORREO_MS = 15 * 60 * 1000;
const EXPIRACION_TELEFONO_MS = 10 * 60 * 1000;
const MSG_CODIGO_INVALIDO = 'Código inválido o expirado. Solicita uno nuevo.';

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(Usuario) private readonly usuarioRepo: Repository<Usuario>,
    @InjectRepository(CodigoVerificacion)
    private readonly codigoRepo: Repository<CodigoVerificacion>,
    @InjectRepository(DispositivoPush)
    private readonly dispositivoPushRepo: Repository<DispositivoPush>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly mailer: MailerService,
    private readonly whatsapp: WhatsappService,
  ) {}

  async obtenerPerfil(usuarioId: string): Promise<UsuarioPerfilDto> {
    return this.aPerfil(await this.cargarUsuario(usuarioId));
  }

  async actualizarPerfil(usuarioId: string, dto: UpdatePerfilDto): Promise<UsuarioPerfilDto> {
    const usuario = await this.cargarUsuario(usuarioId);
    if (usuario.estado !== EstadoUsuario.ACTIVO) {
      throw new ForbiddenException('La cuenta no está activa');
    }

    if (dto.nombres !== undefined) usuario.nombres = dto.nombres;
    if (dto.apellidos !== undefined) usuario.apellidos = dto.apellidos;

    if (dto.correo !== undefined && dto.correo !== usuario.correo) {
      if (dto.correo !== null) {
        const existente = await this.usuarioRepo.findOne({
          where: { correo: dto.correo, id: Not(usuarioId) },
        });
        if (existente) {
          throw new ConflictException('El correo ya está registrado por otro usuario');
        }
      }
      usuario.correo = dto.correo;
      usuario.correoVerificado = false;
    }

    try {
      await this.usuarioRepo.save(usuario);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('El correo ya está registrado por otro usuario');
      }
      throw error;
    }
    return this.aPerfil(await this.cargarUsuario(usuarioId));
  }

  // ===========================================================================
  // Verificación de correo electrónico (v1.1-A)
  // ===========================================================================

  async solicitarVerificacionCorreo(usuarioId: string): Promise<VerificacionCorreoSolicitadaDto> {
    const usuario = await this.cargarUsuarioActivo(usuarioId);
    if (!usuario.correo) {
      throw new BadRequestException('No tienes un correo electrónico registrado en tu perfil');
    }
    if (usuario.correoVerificado) {
      throw new BadRequestException('Tu correo electrónico ya se encuentra verificado');
    }

    await this.verificarLimiteSolicitudes(
      usuario.correo,
      CanalVerificacion.CORREO,
      PropositoVerificacion.REGISTRO,
    );

    const codigo = this.generarCodigo();
    const fechaExpiracion = new Date(Date.now() + EXPIRACION_CORREO_MS);

    await this.codigoRepo.save(
      this.codigoRepo.create({
        usuarioId: usuario.id,
        destino: usuario.correo,
        canal: CanalVerificacion.CORREO,
        proposito: PropositoVerificacion.REGISTRO,
        codigoHash: await bcrypt.hash(codigo, BCRYPT_ROUNDS),
        intentos: 0,
        fechaExpiracion,
        fechaUtilizacion: null,
      }),
    );

    await this.mailer.enviarCodigoVerificacionCorreo(
      usuario.correo,
      codigo,
      EXPIRACION_CORREO_MS / 60_000,
    );

    return {
      expiraEnSegundos: EXPIRACION_CORREO_MS / 1000,
      fechaExpiracion,
      mensaje: 'Enviamos un código de verificación a tu correo electrónico.',
    };
  }

  async confirmarVerificacionCorreo(
    usuarioId: string,
    dto: ConfirmarCorreoDto,
  ): Promise<UsuarioPerfilDto> {
    const usuario = await this.cargarUsuarioActivo(usuarioId);
    if (!usuario.correo) {
      throw new BadRequestException('No tienes un correo electrónico registrado en tu perfil');
    }

    const registro = await this.validarCodigoPendiente({
      usuarioId: usuario.id,
      destino: usuario.correo,
      canal: CanalVerificacion.CORREO,
      proposito: PropositoVerificacion.REGISTRO,
      codigo: dto.codigo,
    });

    await this.dataSource.transaction(async (manager) => {
      const consumido = await manager.update(
        CodigoVerificacion,
        { id: registro.id, fechaUtilizacion: IsNull() },
        { fechaUtilizacion: new Date() },
      );
      if (consumido.affected !== 1) {
        throw new UnauthorizedException(MSG_CODIGO_INVALIDO);
      }
      await manager.update(Usuario, { id: usuario.id }, { correoVerificado: true });
    });

    return this.aPerfil(await this.cargarUsuario(usuarioId));
  }

  // ===========================================================================
  // Cambio de número de teléfono verificado (v1.1-A)
  // ===========================================================================

  async solicitarCambioTelefono(
    usuarioId: string,
    dto: SolicitarCambioTelefonoDto,
  ): Promise<CambioTelefonoSolicitadoDto> {
    const usuario = await this.cargarUsuarioActivo(usuarioId);
    if (dto.nuevoTelefono === usuario.telefono) {
      throw new BadRequestException('El nuevo teléfono debe ser diferente al actual');
    }

    const ocupado = await this.usuarioRepo.findOne({
      where: { telefono: dto.nuevoTelefono, id: Not(usuarioId) },
    });
    if (ocupado) {
      throw new ConflictException('El teléfono ya pertenece a otro usuario');
    }

    await this.verificarLimiteSolicitudes(
      dto.nuevoTelefono,
      CanalVerificacion.WHATSAPP,
      PropositoVerificacion.CAMBIO_TELEFONO,
    );

    const codigo = this.generarCodigo();
    const fechaExpiracion = new Date(Date.now() + EXPIRACION_TELEFONO_MS);

    await this.codigoRepo.save(
      this.codigoRepo.create({
        usuarioId: usuario.id,
        destino: dto.nuevoTelefono,
        canal: CanalVerificacion.WHATSAPP,
        proposito: PropositoVerificacion.CAMBIO_TELEFONO,
        codigoHash: await bcrypt.hash(codigo, BCRYPT_ROUNDS),
        intentos: 0,
        fechaExpiracion,
        fechaUtilizacion: null,
      }),
    );

    await this.whatsapp.enviarCodigo(
      dto.nuevoTelefono,
      codigo,
      PropositoVerificacion.CAMBIO_TELEFONO,
    );

    return {
      expiraEnSegundos: EXPIRACION_TELEFONO_MS / 1000,
      fechaExpiracion,
      whatsappUrl: this.whatsapp.construirEnlaceVerificacion(codigo),
      mensaje: 'Envía el mensaje prellenado por WhatsApp para confirmar tu nuevo número.',
    };
  }

  async confirmarCambioTelefono(
    usuarioId: string,
    dto: ConfirmarCambioTelefonoDto,
  ): Promise<UsuarioPerfilDto> {
    const usuario = await this.cargarUsuarioActivo(usuarioId);

    const registro = await this.validarCodigoPendiente({
      usuarioId: usuario.id,
      destino: dto.nuevoTelefono,
      canal: CanalVerificacion.WHATSAPP,
      proposito: PropositoVerificacion.CAMBIO_TELEFONO,
      codigo: dto.codigo,
    });

    if (!this.whatsapp.estaVerificado(registro.id)) {
      throw new UnauthorizedException(
        'Aún no recibimos tu mensaje de WhatsApp. Envíalo desde el enlace y vuelve a intentar.',
      );
    }

    const ocupado = await this.usuarioRepo.findOne({
      where: { telefono: dto.nuevoTelefono, id: Not(usuarioId) },
    });
    if (ocupado) {
      throw new ConflictException('El teléfono ya pertenece a otro usuario');
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const consumido = await manager.update(
          CodigoVerificacion,
          { id: registro.id, fechaUtilizacion: IsNull() },
          { fechaUtilizacion: new Date() },
        );
        if (consumido.affected !== 1) {
          throw new UnauthorizedException(MSG_CODIGO_INVALIDO);
        }
        await manager.update(
          Usuario,
          { id: usuario.id },
          { telefono: dto.nuevoTelefono, telefonoVerificado: true },
        );
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('El teléfono ya pertenece a otro usuario');
      }
      throw error;
    }

    return this.aPerfil(await this.cargarUsuario(usuarioId));
  }

  // ===========================================================================
  // Eliminación lógica de cuenta (Google Play Store compliance, v1.1-A)
  // ===========================================================================

  async eliminarMiCuenta(usuarioId: string): Promise<CuentaEliminadaResponseDto> {
    const usuario = await this.cargarUsuarioActivo(usuarioId);
    if (usuario.rol.nombre === 'administrador') {
      throw new ForbiddenException('Las cuentas de administrador no pueden eliminarse por esta vía');
    }

    const telefonoAnonimizado = `del_${usuario.id.replace(/-/g, '').slice(0, 16)}`;

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Usuario,
        { id: usuario.id },
        {
          estado: EstadoUsuario.INACTIVO,
          nombres: 'Usuario',
          apellidos: 'Eliminado',
          telefono: telefonoAnonimizado,
          telefonoVerificado: false,
          correo: null,
          correoVerificado: false,
          contrasena: null,
        },
      );

      await manager.update(
        CodigoVerificacion,
        { usuarioId: usuario.id, fechaUtilizacion: IsNull() },
        { fechaUtilizacion: new Date() },
      );

      await manager.update(
        DispositivoPush,
        { usuarioId: usuario.id, activo: true },
        { activo: false },
      );

      const emprendimiento = await manager.findOne(Emprendimiento, {
        where: { usuarioId: usuario.id },
      });
      if (emprendimiento && emprendimiento.estado !== EstadoEmprendimiento.INACTIVO) {
        await manager.update(
          Emprendimiento,
          { id: emprendimiento.id },
          { estado: EstadoEmprendimiento.INACTIVO },
        );
      }
    });

    return { mensaje: 'Tu cuenta ha sido eliminada correctamente.' };
  }

  // ===========================================================================
  // Dispositivos push (FCM multi-dispositivo, v1.2)
  // ===========================================================================

  async registrarDispositivoPush(
    usuarioId: string,
    dto: RegistrarDispositivoPushDto,
  ): Promise<DispositivoPushResponseDto> {
    await this.cargarUsuarioActivo(usuarioId);

    const existente = await this.dispositivoPushRepo.findOne({
      where: { token: dto.token },
    });

    if (existente) {
      existente.usuarioId = usuarioId;
      existente.plataforma = dto.plataforma;
      existente.activo = true;
      existente.fechaActualizacion = new Date();
      const actualizado = await this.dispositivoPushRepo.save(existente);
      return this.aDispositivoPush(actualizado);
    }

    try {
      const nuevo = this.dispositivoPushRepo.create({
        usuarioId,
        token: dto.token,
        plataforma: dto.plataforma,
        activo: true,
      });
      const guardado = await this.dispositivoPushRepo.save(nuevo);
      return this.aDispositivoPush(guardado);
    } catch (error) {
      // Condición de carrera: el mismo token se insertó concurrentemente.
      if ((error as { code?: string }).code === '23505') {
        const concurrente = await this.dispositivoPushRepo.findOne({
          where: { token: dto.token },
        });
        if (concurrente) {
          concurrente.usuarioId = usuarioId;
          concurrente.plataforma = dto.plataforma;
          concurrente.activo = true;
          concurrente.fechaActualizacion = new Date();
          return this.aDispositivoPush(await this.dispositivoPushRepo.save(concurrente));
        }
      }
      throw error;
    }
  }

  async eliminarDispositivoPush(
    usuarioId: string,
    dto: EliminarDispositivoPushDto,
  ): Promise<DispositivoPushEliminadoResponseDto> {
    await this.dispositivoPushRepo.update(
      { usuarioId, token: dto.token, activo: true },
      { activo: false, fechaActualizacion: new Date() },
    );
    return { mensaje: 'Dispositivo push desactivado correctamente.' };
  }

  // ===========================================================================
  // Helpers privados
  // ===========================================================================

  private generarCodigo(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private async verificarLimiteSolicitudes(
    destino: string,
    canal: CanalVerificacion,
    proposito: PropositoVerificacion,
  ): Promise<void> {
    const recientes = await this.codigoRepo.find({
      where: {
        destino,
        canal,
        proposito,
        fechaCreacion: MoreThan(new Date(Date.now() - 60 * 60 * 1000)),
      },
      order: { fechaCreacion: 'DESC' },
    });
    if (recientes.length >= MAX_SOLICITUDES_POR_HORA) {
      throw new HttpException(
        'Demasiadas solicitudes de código. Intenta de nuevo más tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const ultima = recientes[0];
    if (ultima && Date.now() - ultima.fechaCreacion.getTime() < COOLDOWN_MS) {
      throw new HttpException(
        'Espera un minuto antes de solicitar un nuevo código.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async validarCodigoPendiente(params: {
    usuarioId: string;
    destino: string;
    canal: CanalVerificacion;
    proposito: PropositoVerificacion;
    codigo: string;
  }): Promise<CodigoVerificacion> {
    const registro = await this.codigoRepo.findOne({
      where: {
        usuarioId: params.usuarioId,
        destino: params.destino,
        canal: params.canal,
        proposito: params.proposito,
        fechaUtilizacion: IsNull(),
      },
      order: { fechaCreacion: 'DESC' },
    });
    if (!registro || registro.fechaExpiracion.getTime() <= Date.now()) {
      throw new UnauthorizedException(MSG_CODIGO_INVALIDO);
    }
    if (registro.intentos >= MAX_INTENTOS) {
      throw new HttpException(
        'Código bloqueado por demasiados intentos fallidos. Solicita uno nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!(await bcrypt.compare(params.codigo, registro.codigoHash))) {
      await this.codigoRepo.increment({ id: registro.id }, 'intentos', 1);
      throw new UnauthorizedException('Código incorrecto');
    }
    return registro;
  }

  private async cargarUsuarioActivo(usuarioId: string): Promise<Usuario> {
    const usuario = await this.cargarUsuario(usuarioId);
    if (usuario.estado !== EstadoUsuario.ACTIVO) {
      throw new ForbiddenException('La cuenta no está activa');
    }
    return usuario;
  }

  private async cargarUsuario(usuarioId: string): Promise<Usuario> {
    const usuario = await this.usuarioRepo.findOne({
      where: { id: usuarioId },
      relations: { rol: true },
    });
    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return usuario;
  }

  private aDispositivoPush(dispositivo: DispositivoPush): DispositivoPushResponseDto {
    return {
      id: dispositivo.id,
      plataforma: dispositivo.plataforma,
      activo: dispositivo.activo,
      fechaCreacion: dispositivo.fechaCreacion,
      fechaActualizacion: dispositivo.fechaActualizacion,
    };
  }

  private aPerfil(usuario: Usuario): UsuarioPerfilDto {
    return {
      id: usuario.id,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      telefono: usuario.telefono,
      telefonoVerificado: usuario.telefonoVerificado,
      correo: usuario.correo,
      correoVerificado: usuario.correoVerificado,
      estado: usuario.estado,
      rol: usuario.rol.nombre,
      fechaCreacion: usuario.fechaCreacion,
    };
  }
}
