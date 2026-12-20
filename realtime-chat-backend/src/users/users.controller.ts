import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateAvatarDto } from './dto/update-avatar.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import type { User } from './entities/user.entity';
import { UsersService } from './users.service';

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() user: User,
  ) {
    this.usersService.assertIsSelf(id, user.id);
    return this.usersService.update(id, updateUserDto);
  }

  @Patch(':id/avatar')
  updateAvatar(
    @Param('id') id: string,
    @Body() body: UpdateAvatarDto,
    @CurrentUser() user: User,
  ) {
    this.usersService.assertIsSelf(id, user.id);
    return this.usersService.update(id, { avatar: body.avatar });
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    this.usersService.assertIsSelf(id, user.id);
    return this.usersService.remove(id);
  }
}
