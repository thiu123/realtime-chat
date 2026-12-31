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
import { FindThreadsQueryDto } from './dto/find-threads-query.dto';
import {
  DEFAULT_SEARCH_LIMIT,
  SearchMessagesQueryDto,
} from './dto/search-messages-query.dto';
import { UpdateMessageDto } from './dto/update-message.dto';
import { MessagesService } from './messages.service';

@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
  ) {}

  // Phải khai báo TRƯỚC @Get(':id'), không thì 'conversation' bị hiểu là giá trị của :id.
  @Get('conversation/:conversationId')
  async findByConversation(
    @Param('conversationId') conversationId: string,
    @Query() query: FindMessagesQueryDto,
    @CurrentUser() user: User,
  ) {
    await this.conversationsService.findOneForUser(conversationId, user.id);
    return this.messagesService.findByConversation(conversationId, query);
  }

  @Get('conversation/:conversationId/pinned')
  async findPinned(
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: User,
  ) {
    await this.conversationsService.findOneForUser(conversationId, user.id);
    return this.messagesService.findPinned(conversationId);
  }

  // Phải khai báo TRƯỚC @Get(':id'), không thì 'search' bị hiểu là giá trị của :id.
  @Get('search')
  async search(
    @Query() query: SearchMessagesQueryDto,
    @CurrentUser() user: User,
  ) {
    const myConversationIds = await this.conversationsService.findIdsByUserId(
      user.id,
    );
    const scope = query.conversationId
      ? myConversationIds.filter((id) => id === query.conversationId)
      : myConversationIds;

    return this.messagesService.search(
      scope,
      query.q,
      query.limit ?? DEFAULT_SEARCH_LIMIT,
      query.before,
    );
  }

  // Cũng phải khai báo TRƯỚC @Get(':id').
  @Get('threads')
  async findJoinedThreads(
    @CurrentUser() user: User,
    @Query() { before }: FindThreadsQueryDto,
  ) {
    const conversationIds = await this.conversationsService.findIdsByUserId(
      user.id,
    );
    return this.messagesService.findJoinedThreads(
      conversationIds,
      user.id,
      before,
    );
  }

  @Get(':id/thread')
  async findThread(@Param('id') id: string, @CurrentUser() user: User) {
    const root = await this.messagesService.findOne(id);
    await this.conversationsService.findOneForUser(
      root.conversationId,
      user.id,
    );
    return this.messagesService.findThread(id);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const message = await this.messagesService.findOne(id);
    await this.conversationsService.findOneForUser(
      message.conversationId,
      user.id,
    );
    return message;
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateMessageDto: UpdateMessageDto,
    @CurrentUser() user: User,
  ) {
    const message = await this.messagesService.findOne(id);
    await this.conversationsService.findOneForUser(
      message.conversationId,
      user.id,
    );

    return this.messagesService.update(id, user.id, updateMessageDto.content);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    const message = await this.messagesService.findOne(id);
    const conversation = await this.conversationsService.findOneForUser(
      message.conversationId,
      user.id,
    );
    const asModerator = await this.conversationsService.canModerate(
      conversation,
      user.id,
    );

    return this.messagesService.remove(id, user.id, asModerator);
  }
}
