import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';

import { MessageType } from '../entities/message.entity';

export class CreateMessageDto {
  @IsUUID('all', { message: 'conversationId không hợp lệ' })
  conversationId: string;

  /** Không bắt buộc vì tin nhắn ảnh có thể không có chữ. */
  @IsOptional()
  @IsString()
  content?: string;

  /** 'text' | 'emoji' | 'image'. Bỏ trống thì mặc định là 'text'. */
  @IsOptional()
  @IsEnum(MessageType)
  type?: MessageType;

  /** Ảnh dạng base64, chỉ dùng khi type = 'image'. */
  @IsOptional()
  @IsString()
  imageUrl?: string;
}
