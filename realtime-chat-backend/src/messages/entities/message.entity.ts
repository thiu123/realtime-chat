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
import { MessageReaction } from './message-reaction.entity';
import { MessageRead } from './message-read.entity';

export enum MessageType {
  TEXT = 'text',
  EMOJI = 'emoji',
  IMAGE = 'image',
  /** Tin đính kèm một tệp (pdf, docx...). Tệp lưu trên đĩa, xem UploadsController. */
  FILE = 'file',
}

/** Bảng `messages`. */
@Entity('messages')
// Lấy tin nhắn của một cuộc trò chuyện theo thứ tự thời gian.
@Index(['conversationId', 'createdAt'])
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'conversation_id', type: 'varchar', length: 36 })
  conversationId!: string;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'conversation_id' })
  conversation!: Relation<Conversation>;

  @Column({ name: 'sender_id', type: 'varchar', length: 36 })
  senderId!: string;

  /** Chỉ có giá trị khi truy vấn kèm `relations: { sender: true }`. */
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'sender_id' })
  sender?: Relation<User>;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  type!: MessageType;

  /** Nội dung chữ. Có thể rỗng nếu là tin nhắn ảnh không kèm chú thích. */
  @Column({ type: 'mediumtext' })
  content!: string;

  /**
   * Ảnh của tin nhắn ảnh (type = 'image'). Tin mới lưu đường dẫn tới tệp đã upload
   * (`/api/uploads/<uuid>.png`); tin cũ vẫn là chuỗi base64 nên cột giữ kiểu longtext.
   */
  @Column({ name: 'image_url', type: 'longtext', nullable: true })
  imageUrl!: string | null;

  /** Đường dẫn tệp đính kèm (type = 'file'), dạng `/api/uploads/<uuid>.pdf`. */
  @Column({ name: 'file_url', type: 'varchar', length: 255, nullable: true })
  fileUrl!: string | null;

  /** Tên gốc của tệp (để hiển thị và đặt tên khi tải về); đường dẫn trên đĩa là uuid nên không chứa tên này. */
  @Column({ name: 'file_name', type: 'varchar', length: 255, nullable: true })
  fileName!: string | null;

  /** Dung lượng tệp, tính bằng byte. */
  @Column({ name: 'file_size', type: 'int', nullable: true })
  fileSize!: number | null;

  /** Lúc tin được ghim; null = không ghim. Ai trong cuộc trò chuyện cũng ghim/bỏ ghim được. */
  @Column({ name: 'pinned_at', type: 'datetime', precision: 3, nullable: true })
  pinnedAt!: Date | null;

  /** Ai đã ghim. Cố ý không tạo khoá ngoại: chỉ để hiển thị, người đó bị xoá thì tin vẫn ghim. */
  @Column({ name: 'pinned_by_id', type: 'varchar', length: 36, nullable: true })
  pinnedById!: string | null;

  /**
   * Những người đã đọc tin nhắn này (mỗi dòng = một người đọc).
   * Chỉ có giá trị khi truy vấn kèm `relations: { reads: true }`.
   */
  @OneToMany(() => MessageRead, (read) => read.message)
  reads?: Relation<MessageRead[]>;

  @OneToMany(() => MessageReaction, (reaction) => reaction.message)
  reactions?: Relation<MessageReaction[]>;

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

  /** Người này đã đọc tin nhắn chưa? (cần nạp `reads` trước). */
  isReadBy(userId: string) {
    return this.reads?.some((read) => read.userId === userId) ?? false;
  }
}
