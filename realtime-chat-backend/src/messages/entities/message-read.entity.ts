import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';

import { User } from '../../users/entities/user.entity';
import { Message } from './message.entity';

/**
 * Bảng `message_reads`: "người dùng X đã đọc tin nhắn Y".
 *
 * SQL không có cột kiểu mảng để chứa "danh sách người đã đọc", nên tách thành
 * bảng riêng: mỗi dòng là một cặp (tin nhắn, người đọc).
 * Khoá chính gồm 2 cột nên một người không thể "đọc" cùng một tin hai lần.
 */
@Entity('message_reads')
export class MessageRead {
  @PrimaryColumn({ name: 'message_id', type: 'varchar', length: 36 })
  messageId!: string;

  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @ManyToOne(() => Message, (message) => message.reads, {
    onDelete: 'CASCADE', // xoá tin nhắn thì xoá luôn các dòng "đã đọc"
    nullable: false,
  })
  @JoinColumn({ name: 'message_id' })
  message!: Relation<Message>;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  readAt!: Date;
}
