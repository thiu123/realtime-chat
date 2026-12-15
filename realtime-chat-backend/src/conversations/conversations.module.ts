import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MessageRead } from '../messages/entities/message-read.entity';
import { Message } from '../messages/entities/message.entity';
import { User } from '../users/entities/user.entity';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { Conversation } from './entities/conversation.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Conversation,
      // Message: service cần đếm tin nhắn chưa đọc. User: kiểm tra 2 người có tồn tại.
      // MessageRead: bảng "đã đọc" nằm trong truy vấn đếm.
      Message,
      MessageRead,
      User,
    ]),
  ],
  controllers: [ConversationsController],
  providers: [ConversationsService],
  exports: [ConversationsService],
})
export class ConversationsModule {}
