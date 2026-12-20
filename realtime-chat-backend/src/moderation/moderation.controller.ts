import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { User } from '../users/entities/user.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { ModerationService } from './moderation.service';

/**
 * Chặn / báo cáo người dùng. Mọi route đều cần đăng nhập; "mình là ai" luôn lấy từ token.
 */
@UseGuards(JwtAuthGuard)
@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  /** GET /api/moderation/blocks - những người mình đã chặn. */
  @Get('blocks')
  listBlocks(@CurrentUser() user: User) {
    return this.moderationService.listBlockedUsers(user.id);
  }

  /** PUT /api/moderation/blocks/:userId - chặn một người. */
  @Put('blocks/:userId')
  block(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: User,
  ) {
    return this.moderationService.block(user.id, userId);
  }

  /** DELETE /api/moderation/blocks/:userId - bỏ chặn. */
  @Delete('blocks/:userId')
  unblock(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: User,
  ) {
    return this.moderationService.unblock(user.id, userId);
  }

  /** POST /api/moderation/reports - body: { userId, reason, details?, messageId? } */
  @Post('reports')
  report(@Body() dto: CreateReportDto, @CurrentUser() user: User) {
    return this.moderationService.report(user.id, dto);
  }
}
