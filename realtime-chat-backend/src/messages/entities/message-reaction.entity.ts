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
 * Bảng `message_reactions`: "người dùng X đã thả emoji E vào tin nhắn Y".
 *
 * Giống `message_reads`: mỗi dòng là một bộ ba (tin nhắn, người thả, emoji), và khoá chính gồm
 * cả 3 cột nên cùng một người không thể thả cùng một emoji hai lần vào cùng một tin
 * (nhưng vẫn thả được nhiều emoji khác nhau). Bấm lại emoji đã thả = xoá dòng đó.
 */
@Entity('message_reactions')
export class MessageReaction {
  @PrimaryColumn({ name: 'message_id', type: 'varchar', length: 36 })
  messageId!: string;

  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  /**
   * Phải dùng collation `utf8mb4_bin` (so sánh từng byte). Database của dự án dùng
   * `utf8mb4_unicode_ci`, và với collation đó MySQL coi nhiều emoji khác nhau là BẰNG nhau
   * (ví dụ 👍 và 😀), nên khoá chính sẽ báo trùng khi cùng một người thả hai emoji khác nhau.
   */
  @PrimaryColumn({
    type: 'varchar',
    length: 16,
    charset: 'utf8mb4',
    collation: 'utf8mb4_bin',
  })
  emoji!: string;

  @ManyToOne(() => Message, (message) => message.reactions, {
    onDelete: 'CASCADE', // xoá tin nhắn thì xoá luôn các reaction của nó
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
  createdAt!: Date;
}
