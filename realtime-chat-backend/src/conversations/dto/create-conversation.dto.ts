import { IsUUID } from 'class-validator';

/**
 * Body của POST /api/conversations
 *
 * Không có `userId`: người tạo chính là người đang đăng nhập (lấy từ token).
 * Client cũ lỡ gửi thêm `userId` thì ValidationPipe (whitelist) tự bỏ đi.
 */
export class CreateConversationDto {
  /** Người còn lại trong cuộc trò chuyện. */
  @IsUUID('all', { message: 'participantId không hợp lệ' })
  participantId: string;
}
