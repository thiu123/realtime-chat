import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { AuthService } from '../auth/auth.service';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import type { ChatSocket } from './chat.types';

/**
 * Xác thực JWT cho kết nối WebSocket.
 *
 * REST đã có JwtAuthGuard lo việc này, nhưng WebSocket không đi qua guard đó:
 * handshake chỉ xảy ra MỘT lần lúc kết nối, nên phải tự kiểm tra token tại đó
 * rồi nhớ userId vào `client.data` cho mọi sự kiện sau dùng lại.
 *
 * Không có bước này thì client tự khai `senderId` là ai cũng được -> mở DevTools
 * là gửi được tin nhắn dưới tên người khác.
 */
@Injectable()
export class WsAuthService {
  private readonly logger = new Logger(WsAuthService.name);

  constructor(
    // JwtService này do AuthModule export, đã cấu hình sẵn đúng khoá bí mật
    // dùng để ký token, nên không cần truyền lại `secret` khi verify.
    private readonly jwtService: JwtService,
    private readonly authService: AuthService,
  ) {}

  /**
   * Trả về userId lấy từ token, hoặc null nếu thiếu token / token sai / hết hạn /
   * user đã bị xoá khỏi database.
   */
  async authenticate(client: ChatSocket): Promise<string | null> {
    const token = this.extractToken(client);
    if (!token) {
      return null;
    }

    try {
      // verifyAsync kiểm tra cả chữ ký lẫn hạn dùng (exp) của token.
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

  /**
   * Token có thể nằm ở 3 chỗ, ưu tiên theo thứ tự:
   * 1. `auth: { token }` khi gọi io() - cách khuyến nghị của Socket.IO.
   * 2. Header `Authorization: Bearer <token>` - dùng khi client không phải browser.
   * 3. Query string `?token=` - phương án cuối, dễ bị ghi vào log của proxy.
   */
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

    // Chấp nhận cả "Bearer abc" lẫn "abc" cho tiện phía client.
    return token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
  }
}
