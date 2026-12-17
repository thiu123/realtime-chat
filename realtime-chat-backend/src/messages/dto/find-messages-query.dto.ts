import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** Số tin trả về mỗi lần nếu client không nói gì. */
export const DEFAULT_MESSAGE_PAGE_SIZE = 30;

/** Trần cho `limit`, để client không xin cả nghìn tin trong một lần. */
export const MAX_MESSAGE_PAGE_SIZE = 100;

/**
 * Query của GET /api/messages/conversation/:conversationId
 *
 * - Không có `before`: lấy các tin MỚI NHẤT (lần mở cuộc trò chuyện).
 * - Có `before=<id một tin nhắn>`: lấy các tin cũ hơn tin đó (lần cuộn lên đọc tiếp).
 */
export class FindMessagesQueryDto {
  @IsOptional()
  @IsUUID('all', { message: 'before không hợp lệ' })
  before?: string;

  // Query string luôn là chuỗi ("30"), nên cần @Type để ép về số trước khi kiểm tra.
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên' })
  @Min(1)
  @Max(MAX_MESSAGE_PAGE_SIZE)
  limit?: number;
}
