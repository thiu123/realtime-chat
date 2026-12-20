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

/**
 * Các route quản lý người dùng, tất cả đều bắt đầu bằng /api/users.
 *
 * Muốn tạo user mới thì dùng POST /api/auth/signup (ở đó mật khẩu mới được hash),
 * nên ở controller này cố ý không có route POST.
 *
 * Mọi route đều cần đăng nhập. Sửa/xoá thì chỉ được làm với chính mình.
 *
 * Module này KHÔNG import AuthModule (AuthModule đã import UsersModule, import
 * ngược lại sẽ thành vòng tròn). JwtAuthGuard vẫn chạy được vì Passport đăng ký
 * JwtStrategy dùng chung cho cả app ngay khi AuthModule được nạp trong AppModule.
 */
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** GET /api/users - danh bạ, chỉ người đã đăng nhập mới xem được. */
  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  /** GET /api/users/:id */
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  /** PATCH /api/users/:id - body: { name?, avatar? } - chỉ sửa được chính mình. */
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() user: User,
  ) {
    this.usersService.assertIsSelf(id, user.id);
    return this.usersService.update(id, updateUserDto);
  }

  /** PATCH /api/users/:id/avatar - body: { avatar: "data:image/png;base64,..." } */
  @Patch(':id/avatar')
  updateAvatar(
    @Param('id') id: string,
    @Body() body: UpdateAvatarDto,
    @CurrentUser() user: User,
  ) {
    this.usersService.assertIsSelf(id, user.id);
    return this.usersService.update(id, { avatar: body.avatar });
  }

  /** DELETE /api/users/:id - chỉ xoá được tài khoản của chính mình. */
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    this.usersService.assertIsSelf(id, user.id);
    return this.usersService.remove(id);
  }
}
