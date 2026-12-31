import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const DEFAULT_SEARCH_LIMIT = 20;
const MAX_SEARCH_LIMIT = 50;
const MAX_KEYWORD_LENGTH = 100;

export class SearchMessagesQueryDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập từ khoá tìm kiếm' })
  @MaxLength(MAX_KEYWORD_LENGTH, { message: 'Từ khoá tối đa 100 ký tự' })
  q: string;

  @IsOptional()
  @IsUUID('all', { message: 'conversationId không hợp lệ' })
  conversationId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'before không hợp lệ' })
  before?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên' })
  @Min(1)
  @Max(MAX_SEARCH_LIMIT)
  limit?: number;
}
