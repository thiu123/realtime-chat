import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Message } from '../messages/entities/message.entity';
import { User } from '../users/entities/user.entity';
import { ConversationEvents } from './conversation-events';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { ChannelAdmin } from './entities/channel-admin.entity';
import { Conversation } from './entities/conversation.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message, User, ChannelAdmin]),
  ],
  controllers: [ConversationsController],
  providers: [ConversationsService, ConversationEvents],
  exports: [ConversationsService, ConversationEvents],
})
export class ConversationsModule {}
