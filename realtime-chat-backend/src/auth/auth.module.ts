import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UsersModule } from '../users/users.module';
import {
  AUTH_THROTTLE_LIMIT,
  AUTH_THROTTLE_TTL_MS,
  JWT_EXPIRES_IN,
  JWT_FALLBACK_SECRET,
  JWT_SECRET_ENV_KEY,
} from './auth.constants';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RefreshToken } from './entities/refresh-token.entity';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    UsersModule, // để dùng UsersService
    PassportModule,
    TypeOrmModule.forFeature([RefreshToken]),

    // Giới hạn số lần gọi mỗi IP để chặn dò mật khẩu (brute force).
    // Chỉ áp dụng cho route nào gắn ThrottlerGuard (signup, login), xem AuthController.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: AUTH_THROTTLE_TTL_MS, limit: AUTH_THROTTLE_LIMIT }],
      errorMessage: 'Bạn thử quá nhiều lần, vui lòng đợi một phút rồi thử lại',
    }),

    // Cấu hình nơi KÝ token. Khoá bí mật phải trùng với JwtStrategy.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>(JWT_SECRET_ENV_KEY) ?? JWT_FALLBACK_SECRET,
        signOptions: { expiresIn: JWT_EXPIRES_IN },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  // Export luôn JwtModule để ChatGateway xác thực token WebSocket bằng đúng
  // khoá bí mật đã dùng để ký, khỏi phải cấu hình lại lần thứ hai.
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
