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

/**
 * Bảng `conversations`: một cuộc trò chuyện 1-1 giữa 2 người.
 * lastMessage / lastMessageAt được lưu sẵn ở đây để hiển thị danh sách chat
 * mà không phải truy vấn bảng messages cho từng dòng.
 */
@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * Quan hệ nhiều-nhiều với users: một cuộc trò chuyện có nhiều người, một người
   * có nhiều cuộc trò chuyện. Lưu ở bảng nối `conversation_participants`.
   */
  @ManyToMany(() => User)
  @JoinTable({
    name: 'conversation_participants',
    joinColumn: { name: 'conversation_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
  })
  participants: Relation<User[]>;

  @Column({
    name: 'last_message_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  lastMessageId: string | null;

  /**
   * Cố ý không tạo khoá ngoại ở cột này: messages đã trỏ ngược về conversations
   * (xoá cuộc trò chuyện thì xoá tin nhắn), thêm khoá ngoại theo chiều kia sẽ
   * thành vòng tròn và MySQL không xoá dây chuyền được.
   */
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
  lastMessageAt: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updatedAt: Date;

  /** Không phải cột trong DB: ConversationsService tính rồi gắn vào trước khi trả về. */
  unreadCount?: number;

  toJSON() {
    return {
      _id: this.id,
      participants: this.participants,
      lastMessage: this.lastMessage ?? undefined,
      lastMessageAt: this.lastMessageAt ?? undefined,
      unreadCount: this.unreadCount,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
