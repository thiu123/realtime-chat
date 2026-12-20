import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

import { MessageType } from '../entities/message.entity';

export class CreateMessageDto {
  @IsUUID('all', { message: 'conversationId không hợp lệ' })
  conversationId: string;

  /** Không bắt buộc vì tin nhắn ảnh có thể không có chữ. */
  @IsOptional()
  @IsString()
  content?: string;

  /** 'text' | 'emoji' | 'image' | 'file'. Bỏ trống thì mặc định là 'text'. */
  @IsOptional()
  @IsEnum(MessageType)
  type?: MessageType;

  /** Đường dẫn ảnh đã upload (`/api/uploads/<uuid>.png`), chỉ dùng khi type = 'image'. */
  @IsOptional()
  @IsString()
  imageUrl?: string;

  /** Tệp đính kèm đã upload, chỉ dùng khi type = 'file'. */
  @IsOptional()
  @IsString()
  fileUrl?: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  fileSize?: number;
}
