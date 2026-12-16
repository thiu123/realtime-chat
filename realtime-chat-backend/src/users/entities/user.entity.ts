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
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  /** unique: không có 2 tài khoản trùng email (MySQL cũng bỏ qua hoa/thường). */
  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  /**
   * Mật khẩu đã được hash bằng bcrypt, KHÔNG bao giờ lưu dạng thô.
   *
   * `select: false`: mọi câu truy vấn mặc định KHÔNG lấy cột này (kể cả khi user được
   * nạp qua quan hệ như `participants`, `sender`), nên entity trả thẳng cho client
   * cũng không lộ password. Chỉ đăng nhập mới lấy, xem `UsersService.findByEmail`.
   */
  @Column({ type: 'varchar', length: 255, select: false })
  password!: string;

  /**
   * Ảnh đại diện, lưu dạng chuỗi base64 ("data:image/png;base64,...").
   * LONGTEXT vì ảnh có thể lớn hơn 64KB; cột TEXT của MySQL không có giá trị
   * mặc định nên cho phép null (frontend tự đổi null thành '' khi hiển thị).
   */
  @Column({ type: 'longtext', nullable: true })
  avatar!: string | null;

  /** Trạng thái cá nhân kiểu Slack: một emoji (🌴) kèm dòng chữ ("Đang nghỉ phép"). */
  @Column({ name: 'status_emoji', type: 'varchar', length: 16, nullable: true })
  statusEmoji!: string | null;

  @Column({ name: 'status_text', type: 'varchar', length: 100, nullable: true })
  statusText!: string | null;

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
}
