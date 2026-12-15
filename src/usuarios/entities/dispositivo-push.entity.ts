import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { PlataformaPush } from '../../common/enums/index.js';
import { Usuario } from './usuario.entity.js';

@Entity({ name: 'dispositivos_push' })
export class DispositivoPush {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'usuario_id', type: 'uuid' })
  usuarioId: string;

  @Column({ name: 'token', type: 'text', unique: true })
  token: string;

  @Column({ name: 'plataforma', type: 'varchar', length: 16 })
  plataforma: PlataformaPush;

  @Column({ name: 'activo', type: 'boolean', default: true })
  activo: boolean;

  @Column({ name: 'fecha_creacion', type: 'timestamptz', default: () => 'NOW()' })
  fechaCreacion: Date;

  @Column({ name: 'fecha_actualizacion', type: 'timestamptz', nullable: true })
  fechaActualizacion: Date | null;

  @ManyToOne(() => Usuario, (usuario) => usuario.dispositivosPush, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Relation<Usuario>;
}
