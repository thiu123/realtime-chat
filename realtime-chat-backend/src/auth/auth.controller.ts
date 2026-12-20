import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

import { CreateUserDto } from '../users/dto/create-user.dto';
import type { User } from '../users/entities/user.entity';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ThrottlerGuard: quá giới hạn lần gọi trong 1 phút thì trả 429 Too Many Requests.
  /** POST /api/auth/signup - body: { name?, email, password } */
  @UseGuards(ThrottlerGuard)
  @Post('signup')
  signup(@Body() createUserDto: CreateUserDto) {
    return this.authService.signup(createUserDto);
  }

  /** POST /api/auth/login - body: { email, password } */
  @UseGuards(ThrottlerGuard)
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  /**
   * POST /api/auth/refresh - body: { refreshToken }
   * Không cần header Authorization (lúc này access token thường đã hết hạn).
   */
  @UseGuards(ThrottlerGuard)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  /** POST /api/auth/logout - body: { refreshToken }. Không cần header, để đăng xuất được cả khi token đã hết hạn. */
  @Post('logout')
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  /**
   * PATCH /api/auth/password - body: { currentPassword, newPassword }
   * Gắn cả ThrottlerGuard: có access token trong tay cũng không được dò mật khẩu hiện tại vô hạn.
   */
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Patch('password')
  changePassword(@CurrentUser() user: User, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, dto);
  }

  /**
   * GET /api/auth/profile - thông tin của chính mình.
   * Cần gửi kèm header: Authorization: Bearer <access_token>
   */
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@CurrentUser() user: User) {
    return user;
  }
}
