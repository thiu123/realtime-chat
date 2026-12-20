import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';

import { Message } from '../../messages/entities/message.entity';
import { User } from '../../users/entities/user.entity';

/**
 * Bảng `message_bookmarks`: "người dùng X đã lưu tin nhắn Y để xem sau" (Save for later).
 * Riêng tư từng người: người gửi và người kia không biết tin đã bị ai lưu.
 * Khoá chính gồm 2 cột nên một người không thể lưu cùng một tin hai lần.
 */
@Entity('message_bookmarks')
export class MessageBookmark {
  @PrimaryColumn({ name: 'message_id', type: 'varchar', length: 36 })
  messageId!: string;

  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  /** Chỉ có giá trị khi truy vấn kèm `relations: { message: true }`. */
  @ManyToOne(() => Message, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'message_id' })
  message?: Relation<Message>;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt!: Date;
}
