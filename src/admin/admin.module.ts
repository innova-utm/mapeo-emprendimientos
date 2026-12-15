import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ModeracionEmprendimiento } from '../confianza/entities/moderacion-emprendimiento.entity.js';
import { Reporte } from '../confianza/entities/reporte.entity.js';
import { Resena } from '../confianza/entities/resena.entity.js';
import { CategoriaEmprendimiento } from '../emprendimientos/entities/categoria-emprendimiento.entity.js';
import { Emprendimiento } from '../emprendimientos/entities/emprendimiento.entity.js';
import { Ubicacion } from '../geografia/entities/ubicacion.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { Pedido } from '../pedidos/entities/pedido.entity.js';
import { CategoriaProducto } from '../productos/entities/categoria-producto.entity.js';
import { Producto } from '../productos/entities/producto.entity.js';
import { DocumentoLegal } from '../usuarios/entities/documento-legal.entity.js';
import { Rol } from '../usuarios/entities/rol.entity.js';
import { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CategoriaEmprendimiento,
      CategoriaProducto,
      DocumentoLegal,
      Reporte,
      Resena,
      ModeracionEmprendimiento,
      Emprendimiento,
      Ubicacion,
      Usuario,
      Rol,
      Producto,
      Pedido,
    ]),
    NotificationsModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
