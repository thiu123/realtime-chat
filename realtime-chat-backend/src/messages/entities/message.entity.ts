import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';

import { Conversation } from '../../conversations/entities/conversation.entity';
import { User } from '../../users/entities/user.entity';
import { MessageRead } from './message-read.entity';

export enum MessageType {
  TEXT = 'text',
  EMOJI = 'emoji',
  IMAGE = 'image',
}

/** Bảng `messages`. */
@Entity('messages')
// Lấy tin nhắn của một cuộc trò chuyện theo thứ tự thời gian.
@Index(['conversationId', 'createdAt'])
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'conversation_id', type: 'varchar', length: 36 })
  conversationId: string;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'conversation_id' })
  conversation: Relation<Conversation>;

  @Column({ name: 'sender_id', type: 'varchar', length: 36 })
  senderId: string;

  /** Chỉ có giá trị khi truy vấn kèm `relations: { sender: true }`. */
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'sender_id' })
  sender?: Relation<User>;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  type: MessageType;

  /** Nội dung chữ. Có thể rỗng nếu là tin nhắn ảnh không kèm chú thích. */
  @Column({ type: 'mediumtext' })
  content: string;

  /** Ảnh lưu dạng chuỗi base64 (chỉ dùng khi type = 'image'). */
  @Column({ name: 'image_url', type: 'longtext', nullable: true })
  imageUrl: string | null;

  /**
   * Những người đã đọc tin nhắn này (mỗi dòng = một người đọc).
   * Chỉ có giá trị khi truy vấn kèm `relations: { reads: true }`.
   */
  @OneToMany(() => MessageRead, (read) => read.message)
  reads?: Relation<MessageRead[]>;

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

  /** Người này đã đọc tin nhắn chưa? (cần nạp `reads` trước). */
  isReadBy(userId: string) {
    return this.reads?.some((read) => read.userId === userId) ?? false;
  }

  /**
   * Hình dạng JSON trả về cho client. Giữ tên `_id` và `readBy` để frontend
   * không phải sửa gì:
   * - `senderId` là object user nếu đã nạp quan hệ `sender`, không thì chỉ là id.
   * - `readBy` là mảng id người đã đọc.
   */
  toJSON() {
    return {
      _id: this.id,
      conversationId: this.conversationId,
      senderId: this.sender ?? this.senderId,
      type: this.type,
      content: this.content,
      imageUrl: this.imageUrl ?? undefined,
      readBy: this.reads?.map((read) => read.userId),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
