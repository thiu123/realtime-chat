import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { MessagesModule } from '../messages/messages.module';
import { ModerationModule } from '../moderation/moderation.module';
import { UsersModule } from '../users/users.module';
import { CallsGateway } from './calls/calls.gateway';
import { CallsService } from './calls/calls.service';
import { ChatGateway } from './chat.gateway';
import { PresenceService } from './presence.service';
import { WsAuthService } from './ws-auth.service';

@Module({
  imports: [
    MessagesModule,
    ConversationsModule,
    UsersModule,
    AuthModule,
    ModerationModule,
  ],
  providers: [
    ChatGateway,
    CallsGateway,
    PresenceService,
    WsAuthService,
    CallsService,
  ],
})
export class ChatModule {}
