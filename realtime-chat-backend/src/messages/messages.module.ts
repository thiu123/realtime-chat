import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { MessageReaction } from './entities/message-reaction.entity';
import { MessageRead } from './entities/message-read.entity';
import { Message } from './entities/message.entity';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Message, MessageRead, MessageReaction]),
    // AuthModule cung cấp JwtStrategy để JwtAuthGuard hoạt động ở controller này.
    AuthModule,
    // ConversationsService: kiểm tra người đọc tin có phải thành viên cuộc trò chuyện.
    // ConversationsModule không import MessagesModule nên không bị vòng tròn.
    ConversationsModule,
  ],
  controllers: [MessagesController],
  providers: [MessagesService],
  exports: [MessagesService],
})
export class MessagesModule {}
