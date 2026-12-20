import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { User } from '../users/entities/user.entity';
import { ConversationsService } from './conversations.service';
import { CreateConversationDto } from './dto/create-conversation.dto';

/**
 * Mọi route ở đây đều cần đăng nhập (JwtAuthGuard gắn ở cấp class).
 *
 * "Mình là ai" luôn lấy từ token qua @CurrentUser(), KHÔNG lấy từ query hay body:
 * những chỗ đó người dùng tự gõ được, nên ai cũng có thể giả làm người khác.
 */
@UseGuards(JwtAuthGuard)
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  /** GET /api/conversations - danh sách chat của chính mình. */
  @Get()
  findMine(@CurrentUser() user: User) {
    return this.conversationsService.findAllByUserId(user.id);
  }

  /**
   * POST /api/conversations - body: { participantId }
   * Trả về cuộc trò chuyện đã có, hoặc tạo mới nếu 2 người chưa từng nhắn tin.
   */
  @Post()
  create(
    @Body() createConversationDto: CreateConversationDto,
    @CurrentUser() user: User,
  ) {
    return this.conversationsService.createOrGet(
      user.id,
      createConversationDto.participantId,
    );
  }

  /** GET /api/conversations/:id - chỉ thành viên mới xem được. */
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.conversationsService.findOneForUser(id, user.id);
  }

  /** DELETE /api/conversations/:id - chỉ thành viên mới xoá được. */
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.conversationsService.remove(id, user.id);
  }
}
