import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';

import { Message } from '../../messages/entities/message.entity';
import { User } from '../../users/entities/user.entity';

export enum ConversationType {
  DIRECT = 'direct',
  CHANNEL = 'channel',
}

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    type: 'enum',
    enum: ConversationType,
    default: ConversationType.DIRECT,
  })
  type!: ConversationType;

  // Chỉ channel mới có tên; unique để không trùng, DM để null (MySQL cho phép nhiều null).
  @Column({ type: 'varchar', length: 80, nullable: true, unique: true })
  name!: string | null;

  @Column({ type: 'varchar', length: 250, nullable: true })
  description!: string | null;

  @Column({ name: 'is_private', type: 'boolean', default: false })
  isPrivate!: boolean;

  // Không có khoá ngoại: người tạo bị xoá thì channel vẫn còn.
  @Column({
    name: 'created_by_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  createdById!: string | null;

  @ManyToMany(() => User)
  @JoinTable({
    name: 'conversation_participants',
    joinColumn: { name: 'conversation_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
  })
  participants!: Relation<User[]>;

  @Column({
    name: 'last_message_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  lastMessageId!: string | null;

  // Cố ý không có khoá ngoại: messages đã trỏ ngược về conversations, thêm chiều này sẽ thành vòng tròn khi xoá dây chuyền.
  @ManyToOne(() => Message, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'last_message_id' })
  lastMessage?: Relation<Message> | null;

  @Column({
    name: 'last_message_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  lastMessageAt!: Date | null;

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

  // Không phải cột DB: ConversationsService tính rồi gắn vào.
  unreadCount?: number;
  unreadMentionCount?: number;

  // Không phải cột DB: id các quản trị viên (bảng channel_admins), chỉ có ở channel. Chủ channel là createdById.
  adminIds?: string[];
}
