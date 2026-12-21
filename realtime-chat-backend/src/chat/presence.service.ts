import { Injectable } from '@nestjs/common';

export interface DisconnectResult {
  userId: string;
  isOnline: boolean;
}

export type DisconnectListener = (
  event: DisconnectResult & { socketId: string },
) => void;

// Lưu trong RAM: mất khi restart, chạy nhiều server thì phải chuyển sang Redis.
@Injectable()
export class PresenceService {
  private readonly userIdBySocket = new Map<string, string>();

  private readonly socketsByUser = new Map<string, Set<string>>();

  private readonly disconnectListeners: DisconnectListener[] = [];

  onDisconnected(listener: DisconnectListener) {
    this.disconnectListeners.push(listener);
  }

  addSocket(userId: string, socketId: string) {
    this.userIdBySocket.set(socketId, userId);

    const sockets = this.socketsByUser.get(userId) ?? new Set<string>();
    sockets.add(socketId);
    this.socketsByUser.set(userId, sockets);
  }

  removeSocket(socketId: string): DisconnectResult | null {
    const userId = this.userIdBySocket.get(socketId);
    if (!userId) {
      return null;
    }

    this.userIdBySocket.delete(socketId);

    const sockets = this.socketsByUser.get(userId);
    sockets?.delete(socketId);

    const isOnline = Boolean(sockets && sockets.size > 0);
    if (!isOnline) {
      this.socketsByUser.delete(userId);
    }

    for (const listener of this.disconnectListeners) {
      listener({ socketId, userId, isOnline });
    }

    return { userId, isOnline };
  }

  isOnline(userId: string): boolean {
    return this.socketsByUser.has(userId);
  }

  getOnlineUserIds(): string[] {
    return Array.from(this.socketsByUser.keys());
  }
}
