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
import { MessageMention } from './message-mention.entity';
import { MessageReaction } from './message-reaction.entity';
import { MessageRead } from './message-read.entity';

export enum MessageType {
  TEXT = 'text',
  EMOJI = 'emoji',
  IMAGE = 'image',
  FILE = 'file',
}

export interface ThreadSummary {
  replyCount: number;
  lastReplyAt: Date;
  // Người viết tin gốc và mọi người đã trả lời: những ai cần được báo khi có trả lời mới.
  userIds: string[];
}

@Entity('messages')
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

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'sender_id' })
  sender?: Relation<User>;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  type!: MessageType;

  @Column({ type: 'mediumtext' })
  content!: string;

  // Tin cũ lưu base64 nên cột giữ longtext; tin mới chỉ lưu đường dẫn upload.
  @Column({ name: 'image_url', type: 'longtext', nullable: true })
  imageUrl!: string | null;

  @Column({ name: 'file_url', type: 'varchar', length: 255, nullable: true })
  fileUrl!: string | null;

  @Column({ name: 'file_name', type: 'varchar', length: 255, nullable: true })
  fileName!: string | null;

  @Column({ name: 'file_size', type: 'int', nullable: true })
  fileSize!: number | null;

  @Column({ name: 'pinned_at', type: 'datetime', precision: 3, nullable: true })
  pinnedAt!: Date | null;

  // Cố ý không có khoá ngoại: người ghim bị xoá thì tin vẫn giữ ghim.
  @Column({ name: 'pinned_by_id', type: 'varchar', length: 36, nullable: true })
  pinnedById!: string | null;

  // Không dùng updatedAt được vì ghim tin cũng làm nó đổi.
  @Column({ name: 'edited_at', type: 'datetime', precision: 3, nullable: true })
  editedAt!: Date | null;

  // Cố ý không có khoá ngoại: tin gốc bị xoá thì tin trả lời vẫn giữ, client hiện "đã bị xoá".
  @Column({ name: 'reply_to_id', type: 'varchar', length: 36, nullable: true })
  replyToId!: string | null;

  // Không phải cột: MessagesService.attachReplyTo gắn bản xem trước của tin gốc (null nếu tin gốc đã bị xoá).
  replyTo?: Message | null;

  // null là tin ở khung chat chính; có giá trị là tin trả lời trong thread của tin gốc đó.
  @Column({ name: 'thread_id', type: 'varchar', length: 36, nullable: true })
  threadId!: string | null;

  @ManyToOne(() => Message, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'thread_id' })
  threadRoot?: Relation<Message> | null;

  // Không phải cột: MessagesService.attachThreads gắn (null nếu chưa ai trả lời).
  thread?: ThreadSummary | null;

  @OneToMany(() => MessageRead, (read) => read.message)
  reads?: Relation<MessageRead[]>;

  @OneToMany(() => MessageReaction, (reaction) => reaction.message)
  reactions?: Relation<MessageReaction[]>;

  @OneToMany(() => MessageMention, (mention) => mention.message)
  mentions?: Relation<MessageMention[]>;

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

  isMentioning(userId: string) {
    return this.mentions?.some((mention) => mention.userId === userId) ?? false;
  }

  isReadBy(userId: string) {
    return this.reads?.some((read) => read.userId === userId) ?? false;
  }
}
