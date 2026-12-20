import { IsNotEmpty, IsString } from 'class-validator';

/** Body của POST /api/auth/refresh và POST /api/auth/logout */
export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty({ message: 'Thiếu refresh token' })
  refreshToken: string;
}
