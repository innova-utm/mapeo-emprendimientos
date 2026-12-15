import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Emprendimiento } from '../emprendimientos/entities/emprendimiento.entity.js';
import { MailModule } from '../mail/mail.module.js';
import { WhatsappModule } from '../whatsapp/whatsapp.module.js';
import { CodigoVerificacion } from './entities/codigo-verificacion.entity.js';
import { DispositivoPush } from './entities/dispositivo-push.entity.js';
import { Usuario } from './entities/usuario.entity.js';
import { UsuariosController } from './usuarios.controller.js';
import { UsuariosService } from './usuarios.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Usuario, CodigoVerificacion, DispositivoPush, Emprendimiento]),
    MailModule,
    WhatsappModule,
  ],
  controllers: [UsuariosController],
  providers: [UsuariosService],
  exports: [UsuariosService],
})
export class UsuariosModule {}
