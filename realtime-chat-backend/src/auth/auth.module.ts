import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ConversationsModule } from '../conversations/conversations.module';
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
    UsersModule,
    ConversationsModule,
    PassportModule,
    TypeOrmModule.forFeature([RefreshToken]),

    // Chỉ áp dụng cho route gắn ThrottlerGuard.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: AUTH_THROTTLE_TTL_MS, limit: AUTH_THROTTLE_LIMIT }],
      errorMessage: 'Bạn thử quá nhiều lần, vui lòng đợi một phút rồi thử lại',
    }),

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
  // Export JwtModule để ChatGateway xác thực token WebSocket bằng cùng khoá.
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
