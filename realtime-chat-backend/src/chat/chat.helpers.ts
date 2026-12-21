import type { Logger } from '@nestjs/common';

import type { ChatSocket } from './chat.types';

export function getUserId(client: ChatSocket): string | null {
  const userId = client.data?.userId;

  return typeof userId === 'string' && userId.length > 0 ? userId : null;
}

export function getUserRoom(userId: string) {
  return `user:${userId}`;
}

export function unauthorized() {
  return { status: 'error', message: 'Chưa xác thực' };
}

export function toErrorResponse(
  logger: Logger,
  error: unknown,
  context: string,
) {
  const message = error instanceof Error ? error.message : 'Đã có lỗi xảy ra';
  logger.error(`${context}: ${message}`);

  return { status: 'error', message };
}
