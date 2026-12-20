import { IsOptional, IsString, MaxLength } from 'class-validator';

// Cố ý không cho sửa email/password: password phải đi qua luồng đổi mật khẩu để được hash.
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  name?: string;

  @IsOptional()
  @IsString()
  avatar?: string;
}
