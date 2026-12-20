import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { User } from '../users/entities/user.entity';
import { BookmarksService } from './bookmarks.service';

/** "Save for later": danh sách tin đã lưu của chính mình (lấy từ token). */
@UseGuards(JwtAuthGuard)
@Controller('bookmarks')
export class BookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  /** GET /api/bookmarks */
  @Get()
  list(@CurrentUser() user: User) {
    return this.bookmarksService.list(user.id);
  }

  /** PUT /api/bookmarks/:messageId - lưu tin. */
  @Put(':messageId')
  add(
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @CurrentUser() user: User,
  ) {
    return this.bookmarksService.add(user.id, messageId);
  }

  /** DELETE /api/bookmarks/:messageId - bỏ lưu. */
  @Delete(':messageId')
  remove(
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @CurrentUser() user: User,
  ) {
    return this.bookmarksService.remove(user.id, messageId);
  }
}
