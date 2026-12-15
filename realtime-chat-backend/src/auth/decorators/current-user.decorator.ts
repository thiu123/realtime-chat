import { ExecutionContext, createParamDecorator } from '@nestjs/common';

import { User } from '../../users/entities/user.entity';

/**
 * Decorator tự viết để lấy user đang đăng nhập ra khỏi request.
 *
 * Sau khi JwtAuthGuard chạy xong, Passport gắn kết quả của JwtStrategy.validate()
 * vào `request.user`. Thay vì viết `@Request() req` rồi `req.user` (kiểu any),
 * ta dùng: `getProfile(@CurrentUser() user: User)`.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User => {
    const request = context.switchToHttp().getRequest<{ user: User }>();
    return request.user;
  },
);
