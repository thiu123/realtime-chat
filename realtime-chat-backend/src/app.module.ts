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

/**
 * Module gốc của ứng dụng.
 * NestJS tổ chức code thành cây module: AppModule gom tất cả module con lại.
 */
@Module({
  imports: [
    // Đọc file .env. isGlobal: true -> mọi module đều inject được ConfigService.
    ConfigModule.forRoot({ isGlobal: true }),

    // Kết nối MySQL. Dùng forRootAsync vì cần ConfigService đọc .env xong trước.
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql' as const,
        host: config.get<string>('DB_HOST') ?? 'localhost',
        port: Number(config.get<string>('DB_PORT') ?? 3306),
        username: config.get<string>('DB_USERNAME') ?? 'root',
        password: config.get<string>('DB_PASSWORD') ?? '',
        database: config.get<string>('DB_NAME') ?? 'realtime_chat',
        // utf8mb4 để lưu được emoji và tiếng Việt có dấu.
        charset: 'utf8mb4',
        // Đọc/ghi giờ theo UTC để ngày giờ trả về client không bị lệch múi giờ.
        timezone: 'Z',
        // Tự gom các entity đã đăng ký bằng TypeOrmModule.forFeature ở từng module.
        autoLoadEntities: true,
        // synchronize: tự tạo/sửa bảng cho khớp với entity. Tiện khi đang học và
        // phát triển, nhưng có thể làm mất dữ liệu nếu sửa entity -> KHÔNG bật khi
        // chạy thật (mặc định tắt khi NODE_ENV=production, hoặc ép bằng DB_SYNCHRONIZE).
        synchronize:
          config.get<string>('DB_SYNCHRONIZE') !== undefined
            ? config.get<string>('DB_SYNCHRONIZE') === 'true'
            : config.get<string>('NODE_ENV') !== 'production',
      }),
    }),

    UsersModule, // CRUD người dùng
    AuthModule, // đăng ký / đăng nhập / xác thực bằng JWT
    ConversationsModule, // cuộc trò chuyện giữa 2 người
    MessagesModule, // tin nhắn trong cuộc trò chuyện
    BookmarksModule, // lưu tin nhắn để xem sau
    ModerationModule, // chặn / báo cáo người dùng
    UploadsModule, // tải tệp lên và phát lại
    ChatModule, // WebSocket: gửi/nhận tin nhắn realtime
  ],
  controllers: [AppController],
})
export class AppModule {}
