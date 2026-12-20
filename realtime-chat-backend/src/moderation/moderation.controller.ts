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

@UseGuards(JwtAuthGuard)
@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get('blocks')
  listBlocks(@CurrentUser() user: User) {
    return this.moderationService.listBlockedUsers(user.id);
  }

  @Put('blocks/:userId')
  block(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: User,
  ) {
    return this.moderationService.block(user.id, userId);
  }

  @Delete('blocks/:userId')
  unblock(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: User,
  ) {
    return this.moderationService.unblock(user.id, userId);
  }

  @Post('reports')
  report(@Body() dto: CreateReportDto, @CurrentUser() user: User) {
    return this.moderationService.report(user.id, dto);
  }
}
