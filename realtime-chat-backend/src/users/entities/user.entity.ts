import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  // select: false để không lộ password kể cả khi user được nạp qua quan hệ; chỉ lấy tường minh ở UsersService.findByEmail.
  @Column({ type: 'varchar', length: 255, select: false })
  password!: string;

  // LONGTEXT vì ảnh base64 có thể lớn hơn 64KB.
  @Column({ type: 'longtext', nullable: true })
  avatar!: string | null;

  @Column({ name: 'status_emoji', type: 'varchar', length: 16, nullable: true })
  statusEmoji!: string | null;

  @Column({ name: 'status_text', type: 'varchar', length: 100, nullable: true })
  statusText!: string | null;

  // Cố ý không dùng @DeleteDateColumn: TypeORM sẽ tự ẩn user này khỏi participants / sender của chat cũ.
  @Column({
    name: 'deleted_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  deletedAt!: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updatedAt!: Date;
}
