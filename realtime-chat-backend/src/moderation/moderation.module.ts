import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ConversationsModule } from '../conversations/conversations.module';
import { MessagesModule } from '../messages/messages.module';
import { User } from '../users/entities/user.entity';
import { UserBlock } from './entities/user-block.entity';
import { UserReport } from './entities/user-report.entity';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserBlock, UserReport, User]),
    // Báo cáo kèm tin nhắn cần đọc tin và kiểm tra người báo cáo có thuộc cuộc trò chuyện.
    MessagesModule,
    ConversationsModule,
  ],
  controllers: [ModerationController],
  providers: [ModerationService],
  // ChatGateway dùng isBlockedBetween để chặn gửi tin.
  exports: [ModerationService],
})
export class ModerationModule {}
