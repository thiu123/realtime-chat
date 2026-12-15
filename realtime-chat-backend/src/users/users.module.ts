import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from './entities/user.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  // forFeature: đăng ký entity User để inject được repository vào service.
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [UsersController],
  providers: [UsersService],
  // exports: cho phép module khác (AuthModule) dùng lại UsersService.
  exports: [UsersService],
})
export class UsersModule {}
