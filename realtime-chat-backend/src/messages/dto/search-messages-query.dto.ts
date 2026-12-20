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

/** Số kết quả trả về mỗi lần nếu client không nói gì. */
export const DEFAULT_SEARCH_LIMIT = 20;
const MAX_SEARCH_LIMIT = 50;
const MAX_KEYWORD_LENGTH = 100;

/**
 * Query của GET /api/messages/search?q=<từ khoá>&conversationId=<tuỳ chọn>&limit=<tuỳ chọn>
 *
 * Không có `conversationId` thì tìm trong mọi cuộc trò chuyện của người đang đăng nhập.
 */
export class SearchMessagesQueryDto {
  // Bỏ khoảng trắng hai đầu trước khi kiểm tra: "   " coi như chưa nhập gì.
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
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên' })
  @Min(1)
  @Max(MAX_SEARCH_LIMIT)
  limit?: number;
}
