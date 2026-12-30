import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from './entities/user.entity';
import { UserEvents } from './user-events';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  // Không import AuthModule: AuthModule đã import UsersModule nên sẽ thành vòng tròn.
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [UsersController],
  providers: [UsersService, UserEvents],
  exports: [UsersService, UserEvents],
})
export class UsersModule {}
