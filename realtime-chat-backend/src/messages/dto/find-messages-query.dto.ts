import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export const DEFAULT_MESSAGE_PAGE_SIZE = 30;

export const MAX_MESSAGE_PAGE_SIZE = 100;

export class FindMessagesQueryDto {
  @IsOptional()
  @IsUUID('all', { message: 'before không hợp lệ' })
  before?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên' })
  @Min(1)
  @Max(MAX_MESSAGE_PAGE_SIZE)
  limit?: number;
}
