import { Module } from '@nestjs/common';

import { UploadsController } from './uploads.controller';

/**
 * Tải tệp lên và phát lại tệp. Không cần service/database: tệp nằm trên đĩa, còn
 * tin nhắn chỉ lưu đường dẫn tới nó (xem Message.imageUrl / fileUrl).
 *
 * Không import AuthModule: JwtAuthGuard vẫn chạy vì Passport đã đăng ký JwtStrategy
 * cho cả app (giống UsersModule).
 */
@Module({
  controllers: [UploadsController],
})
export class UploadsModule {}
