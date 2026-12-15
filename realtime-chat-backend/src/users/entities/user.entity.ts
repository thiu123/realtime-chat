import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Bảng `users` trong MySQL.
 *
 * Entity = một class đại diện cho một bảng; mỗi @Column là một cột.
 * Id là UUID (chuỗi 36 ký tự) để frontend vẫn coi id là chuỗi như trước.
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** unique: không có 2 tài khoản trùng email (MySQL cũng bỏ qua hoa/thường). */
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  /** Mật khẩu đã được hash bằng bcrypt, KHÔNG bao giờ lưu dạng thô. */
  @Column({ type: 'varchar', length: 255 })
  password: string;

  /**
   * Ảnh đại diện, lưu dạng chuỗi base64 ("data:image/png;base64,...").
   * LONGTEXT vì ảnh có thể lớn hơn 64KB; cột TEXT của MySQL không có giá trị
   * mặc định nên cho phép null rồi đổi thành '' ở toJSON.
   */
  @Column({ type: 'longtext', nullable: true })
  avatar: string | null;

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

  /**
   * Hình dạng JSON trả về cho client (giữ `_id` như thời MongoDB để frontend
   * không phải sửa). Nhờ đây mà password không bao giờ bị lộ ra ngoài API.
   */
  toJSON() {
    return {
      _id: this.id,
      name: this.name,
      email: this.email,
      avatar: this.avatar ?? '',
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
