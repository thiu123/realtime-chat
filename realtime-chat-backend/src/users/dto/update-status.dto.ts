import { IsOptional, IsString, MaxLength } from 'class-validator';

// Nhận qua WebSocket nên không qua ValidationPipe; UsersService.updateStatus tự kiểm tra lại.
export class UpdateStatusDto {
  @IsOptional()
  @IsString()
  @MaxLength(16)
  statusEmoji?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  statusText?: string;
}
