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

/**
 * Bảng `refresh_tokens`: các refresh token còn hiệu lực của người dùng.
 *
 * Chỉ lưu BẢN BĂM (sha256) của token, không lưu token thật: database có lộ ra thì kẻ xấu
 * cũng không dùng được các dòng này để đăng nhập (giống cách ta băm mật khẩu).
 */
@Entity('refresh_tokens')
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  /** sha256 dạng hex (64 ký tự). unique: vừa là chỉ mục để tra nhanh, vừa chặn trùng. */
  @Index({ unique: true })
  @Column({ name: 'token_hash', type: 'char', length: 64 })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3 })
  expiresAt!: Date;

  /**
   * Lúc token bị thu hồi (đã dùng để đổi lấy cặp mới, đăng xuất, hoặc đổi mật khẩu);
   * null = còn dùng được. Giữ lại dòng đã thu hồi để phát hiện token cũ bị dùng lại.
   */
  @Column({
    name: 'revoked_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  revokedAt!: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt!: Date;
}
