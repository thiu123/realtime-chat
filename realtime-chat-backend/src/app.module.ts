import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';
import { ChatModule } from './chat/chat.module';
import { ConversationsModule } from './conversations/conversations.module';
import { MessagesModule } from './messages/messages.module';
import { ModerationModule } from './moderation/moderation.module';
import { UploadsModule } from './uploads/uploads.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql' as const,
        host: config.get<string>('DB_HOST') ?? 'localhost',
        port: Number(config.get<string>('DB_PORT') ?? 3306),
        username: config.get<string>('DB_USERNAME') ?? 'root',
        password: config.get<string>('DB_PASSWORD') ?? '',
        database: config.get<string>('DB_NAME') ?? 'slack_clone',
        // utf8mb4 để lưu được emoji và tiếng Việt có dấu.
        charset: 'utf8mb4',
        // Đọc/ghi giờ theo UTC để ngày giờ trả về client không bị lệch múi giờ.
        timezone: 'Z',
        autoLoadEntities: true,
        // MySQL 8 mới khởi động cần lấy public key để xác thực; chỉ bật trong mạng nội bộ docker.
        extra: {
          allowPublicKeyRetrieval:
            config.get<string>('DB_ALLOW_PUBLIC_KEY_RETRIEVAL') === 'true',
        },
        // Sửa entity có thể mất dữ liệu: mặc định tắt ở production, ép bằng DB_SYNCHRONIZE.
        synchronize:
          config.get<string>('DB_SYNCHRONIZE') !== undefined
            ? config.get<string>('DB_SYNCHRONIZE') === 'true'
            : config.get<string>('NODE_ENV') !== 'production',
      }),
    }),

    UsersModule,
    AuthModule,
    ConversationsModule,
    MessagesModule,
    BookmarksModule,
    ModerationModule,
    UploadsModule,
    ChatModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
