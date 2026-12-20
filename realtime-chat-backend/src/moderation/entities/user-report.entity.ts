import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { User } from '../../users/entities/user.entity';

export enum ReportReason {
  SPAM = 'spam',
  HARASSMENT = 'harassment',
  INAPPROPRIATE = 'inappropriate',
  OTHER = 'other',
}

/**
 * Bảng `user_reports`: báo cáo một người dùng (có thể kèm một tin nhắn cụ thể).
 * Hiện chỉ LƯU báo cáo; chưa có vai trò quản trị nên chưa có màn hình xem báo cáo.
 */
@Entity('user_reports')
// Đếm số báo cáo gần đây của một người để chặn gửi hàng loạt.
@Index(['reporterId', 'createdAt'])
export class UserReport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'reporter_id', type: 'varchar', length: 36 })
  reporterId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'reporter_id' })
  reporter!: Relation<User>;

  @Column({ name: 'reported_user_id', type: 'varchar', length: 36 })
  reportedUserId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'reported_user_id' })
  reportedUser!: Relation<User>;

  /**
   * Tin nhắn bị báo cáo (nếu có). Cố ý không có khoá ngoại: người bị báo cáo xoá tin
   * thì báo cáo vẫn còn nguyên để xem xét.
   */
  @Column({ name: 'message_id', type: 'varchar', length: 36, nullable: true })
  messageId!: string | null;

  @Column({ type: 'enum', enum: ReportReason })
  reason!: ReportReason;

  @Column({ type: 'varchar', length: 500, nullable: true })
  details!: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt!: Date;
}
