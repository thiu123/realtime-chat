import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConversationsService } from '../conversations/conversations.service';
import type { User } from '../users/entities/user.entity';
import { FindMessagesQueryDto } from './dto/find-messages-query.dto';
import {
  DEFAULT_SEARCH_LIMIT,
  SearchMessagesQueryDto,
} from './dto/search-messages-query.dto';
import { UpdateMessageDto } from './dto/update-message.dto';
import { MessagesService } from './messages.service';

/**
 * Các route REST cho tin nhắn. Tất cả đều cần đăng nhập (JwtAuthGuard ở cấp class).
 *
 * Trong ứng dụng chat, việc GỬI tin nhắn đi qua WebSocket (xem ChatGateway)
 * để mọi người nhận được ngay lập tức. REST ở đây dùng để tải lịch sử tin nhắn
 * và để sửa/xoá khi không cần realtime.
 *
 * Đọc tin thì phải là thành viên của cuộc trò chuyện chứa tin đó; người ngoài
 * nhận 404 giống như tin không tồn tại.
 */
@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
  ) {}

  /**
   * GET /api/messages/conversation/:conversationId?before=<messageId>&limit=30
   * Trả về { messages, hasMore }, xem MessagesService.findByConversation.
   *
   * Route này phải khai báo TRƯỚC @Get(':id'), nếu không NestJS sẽ hiểu
   * "conversation" chính là giá trị của :id.
   */
  @Get('conversation/:conversationId')
  async findByConversation(
    @Param('conversationId') conversationId: string,
    @Query() query: FindMessagesQueryDto,
    @CurrentUser() user: User,
  ) {
    // Bước 1: phải là thành viên (không thì ném 404).
    await this.conversationsService.findOneForUser(conversationId, user.id);
    // Bước 2: lấy một trang tin nhắn.
    return this.messagesService.findByConversation(conversationId, query);
  }

  /**
   * GET /api/messages/conversation/:conversationId/pinned
   * Các tin đang được ghim trong cuộc trò chuyện, ghim mới nhất lên đầu.
   */
  @Get('conversation/:conversationId/pinned')
  async findPinned(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: User,
  ) {
    await this.conversationsService.findOneForUser(conversationId, user.id);
    return this.messagesService.findPinned(conversationId);
  }

  /**
   * GET /api/messages/search?q=<từ khoá>&conversationId=<tuỳ chọn>&limit=<tuỳ chọn>
   * Trả về { messages }, mới nhất lên đầu, chỉ trong các cuộc trò chuyện mình tham gia.
   *
   * Phải khai báo TRƯỚC @Get(':id'), nếu không "search" bị hiểu là giá trị của :id.
   */
  @Get('search')
  async search(
    @Query() query: SearchMessagesQueryDto,
    @CurrentUser() user: User,
  ) {
    // Phạm vi tìm kiếm lấy từ token: chỉ những cuộc trò chuyện mình là thành viên.
    const myConversationIds = await this.conversationsService.findIdsByUserId(
      user.id,
    );
    // Chỉ định một cuộc trò chuyện không phải của mình thì không có gì để tìm (rỗng).
    const scope = query.conversationId
      ? myConversationIds.filter((id) => id === query.conversationId)
      : myConversationIds;

    const messages = await this.messagesService.search(
      scope,
      query.q,
      query.limit ?? DEFAULT_SEARCH_LIMIT,
    );

    return { messages };
  }

  /** GET /api/messages/:id */
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const message = await this.messagesService.findOne(id);
    await this.conversationsService.findOneForUser(
      message.conversationId,
      user.id,
    );
    return message;
  }

  /**
   * PATCH /api/messages/:id - body: { content }
   *
   * Id người sửa được lấy từ token, không lấy từ body: nếu tin người dùng
   * tự khai senderId thì ai cũng sửa được tin của người khác.
   */
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateMessageDto: UpdateMessageDto,
    @CurrentUser() user: User,
  ) {
    return this.messagesService.update(id, user.id, updateMessageDto.content);
  }

  /** DELETE /api/messages/:id */
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.messagesService.remove(id, user.id);
  }
}
