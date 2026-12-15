import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DispositivoPush } from '../usuarios/entities/dispositivo-push.entity.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([DispositivoPush])],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
