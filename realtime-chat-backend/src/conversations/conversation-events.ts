import { EventEmitter } from 'node:events';

import { Injectable } from '@nestjs/common';

import type { Conversation } from './entities/conversation.entity';

export interface ConversationRemovedEvent {
  conversationId: string;
  userIds: string[];
}

// Cầu nối để service báo cho ChatGateway phát realtime mà không import ChatModule (tránh vòng tròn).
@Injectable()
export class ConversationEvents {
  private readonly emitter = new EventEmitter();

  emitUpdated(conversation: Conversation) {
    this.emitter.emit('updated', conversation);
  }

  emitRemoved(event: ConversationRemovedEvent) {
    this.emitter.emit('removed', event);
  }

  onUpdated(listener: (conversation: Conversation) => void) {
    this.emitter.on('updated', listener);
  }

  onRemoved(listener: (event: ConversationRemovedEvent) => void) {
    this.emitter.on('removed', listener);
  }
}
