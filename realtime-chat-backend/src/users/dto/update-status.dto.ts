import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Dữ liệu đổi trạng thái cá nhân (nhận qua WebSocket, sự kiện 'updateStatus').
 * Để trống cả hai trường nghĩa là xoá trạng thái.
 *
 * Lưu ý: các decorator bên dưới chỉ có tác dụng khi dữ liệu đi qua ValidationPipe
 * (REST). Với WebSocket thì UsersService.updateStatus tự kiểm tra lại.
 */
export class UpdateStatusDto {
  /** Một emoji, ví dụ "🌴". */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  statusEmoji?: string;

  /** Dòng chữ ngắn, ví dụ "Đang nghỉ phép". */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  statusText?: string;
}
