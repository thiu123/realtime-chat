import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';

import { User } from '../../users/entities/user.entity';

/**
 * Bảng `user_blocks`: "người dùng X đã chặn người dùng Y".
 * Khoá chính gồm 2 cột nên một người không thể chặn cùng một người hai lần.
 */
@Entity('user_blocks')
export class UserBlock {
  @PrimaryColumn({ name: 'blocker_id', type: 'varchar', length: 36 })
  blockerId!: string;

  @PrimaryColumn({ name: 'blocked_id', type: 'varchar', length: 36 })
  blockedId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'blocker_id' })
  blocker!: Relation<User>;

  /** Chỉ có giá trị khi truy vấn kèm `relations: { blocked: true }`. */
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'blocked_id' })
  blocked?: Relation<User>;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt!: Date;
}
