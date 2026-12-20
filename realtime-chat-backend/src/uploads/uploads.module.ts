import { Module } from '@nestjs/common';

import { UploadsController } from './uploads.controller';

// Không import AuthModule: JwtAuthGuard vẫn chạy vì Passport đã đăng ký JwtStrategy cho cả app.
@Module({
  controllers: [UploadsController],
})
export class UploadsModule {}
