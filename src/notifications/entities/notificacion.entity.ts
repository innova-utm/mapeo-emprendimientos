import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { TipoNotificacion } from '../../common/enums/index.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';

@Entity({ name: 'notificaciones' })
@Index('idx_notificaciones_usuario_leida_fecha', ['usuarioId', 'leida', 'fechaCreacion'])
export class Notificacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'usuario_id', type: 'uuid' })
  usuarioId: string;

  @Column({ name: 'tipo', type: 'varchar', length: 50 })
  tipo: TipoNotificacion;

  @Column({ name: 'titulo', type: 'varchar', length: 255 })
  titulo: string;

  @Column({ name: 'cuerpo', type: 'text' })
  cuerpo: string;

  @Column({ name: 'data', type: 'jsonb', nullable: true })
  data: Record<string, string> | null;

  @Column({ name: 'leida', type: 'boolean', default: false })
  leida: boolean;

  @Column({ name: 'fecha_creacion', type: 'timestamptz', default: () => 'NOW()' })
  fechaCreacion: Date;

  @ManyToOne(() => Usuario, (usuario) => usuario.notificaciones, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Relation<Usuario>;
}
