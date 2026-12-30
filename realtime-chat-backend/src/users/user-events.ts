import { EventEmitter } from 'node:events';

import { Injectable } from '@nestjs/common';

import type { User } from './entities/user.entity';

// Cầu nối để service báo cho ChatGateway mà không import ChatModule (tránh vòng tròn), giống ConversationEvents.
@Injectable()
export class UserEvents {
  private readonly emitter = new EventEmitter();

  emitUpdated(user: User) {
    this.emitter.emit('updated', user);
  }

  onUpdated(listener: (user: User) => void) {
    this.emitter.on('updated', listener);
  }
}
