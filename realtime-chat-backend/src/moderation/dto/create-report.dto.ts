import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

import { ReportReason } from '../entities/user-report.entity';

export class CreateReportDto {
  @IsUUID('all', { message: 'userId không hợp lệ' })
  userId: string;

  @IsEnum(ReportReason, { message: 'Lý do báo cáo không hợp lệ' })
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Ghi chú tối đa 500 ký tự' })
  details?: string;

  @IsOptional()
  @IsUUID('all', { message: 'messageId không hợp lệ' })
  messageId?: string;
}
