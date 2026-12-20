import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { AuthService } from '../auth/auth.service';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import type { ChatSocket } from './chat.types';

// WebSocket không đi qua JwtAuthGuard nên phải tự xác thực token lúc handshake.
@Injectable()
export class WsAuthService {
  private readonly logger = new Logger(WsAuthService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly authService: AuthService,
  ) {}

  async authenticate(client: ChatSocket): Promise<string | null> {
    const token = this.extractToken(client);
    if (!token) {
      return null;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);

      // Token đúng chữ ký nhưng user có thể đã bị xoá -> phải kiểm tra lại.
      const user = await this.authService.validateUser(payload.sub);

      return user?.id ?? null;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'token không hợp lệ';
      this.logger.warn(`Từ chối socket ${client.id}: ${message}`);

      return null;
    }
  }

  // Thứ tự ưu tiên: auth.token, header Authorization, query ?token= (dễ lọt vào log của proxy).
  private extractToken(client: ChatSocket): string | null {
    const { auth, headers, query } = client.handshake;
    const candidates: unknown[] = [
      auth?.token,
      headers?.authorization,
      query?.token,
    ];

    const token = candidates.find(
      (value): value is string => typeof value === 'string' && value.length > 0,
    );
    if (!token) {
      return null;
    }

    return token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
  }
}
