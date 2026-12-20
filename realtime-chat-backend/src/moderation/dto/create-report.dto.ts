import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

import { ReportReason } from '../entities/user-report.entity';

/** Body của POST /api/moderation/reports */
export class CreateReportDto {
  /** Người bị báo cáo. Người báo cáo là người đang đăng nhập (lấy từ token). */
  @IsUUID('all', { message: 'userId không hợp lệ' })
  userId: string;

  @IsEnum(ReportReason, { message: 'Lý do báo cáo không hợp lệ' })
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Ghi chú tối đa 500 ký tự' })
  details?: string;

  /** Tin nhắn cụ thể bị báo cáo (không bắt buộc). */
  @IsOptional()
  @IsUUID('all', { message: 'messageId không hợp lệ' })
  messageId?: string;
}
