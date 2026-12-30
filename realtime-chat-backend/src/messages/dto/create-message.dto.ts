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

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsEnum(MessageType)
  type?: MessageType;

  @IsOptional()
  @IsUUID('all', { message: 'replyToId không hợp lệ' })
  replyToId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'threadId không hợp lệ' })
  threadId?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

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
