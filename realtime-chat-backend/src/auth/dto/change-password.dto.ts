import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/** Body của PATCH /api/auth/password */
export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu hiện tại' })
  currentPassword: string;

  // bcrypt chỉ đọc 72 byte đầu, nên mật khẩu dài hơn sẽ bị cắt âm thầm: chặn luôn cho rõ ràng.
  @IsString()
  @MinLength(6, { message: 'Mật khẩu mới phải có ít nhất 6 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu mới tối đa 72 ký tự' })
  newPassword: string;
}
