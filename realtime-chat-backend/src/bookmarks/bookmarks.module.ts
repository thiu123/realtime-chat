import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ConversationsModule } from '../conversations/conversations.module';
import { MessagesModule } from '../messages/messages.module';
import { BookmarksController } from './bookmarks.controller';
import { BookmarksService } from './bookmarks.service';
import { MessageBookmark } from './entities/message-bookmark.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([MessageBookmark]),
    // Lưu tin cần đọc tin và kiểm tra người lưu có thuộc cuộc trò chuyện hay không.
    MessagesModule,
    ConversationsModule,
  ],
  controllers: [BookmarksController],
  providers: [BookmarksService],
})
export class BookmarksModule {}
