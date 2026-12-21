import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { User } from '../users/entities/user.entity';
import { ConversationsService } from './conversations.service';
import { AddMembersDto } from './dto/add-members.dto';
import { CreateChannelDto } from './dto/create-channel.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { UpdateChannelDto } from './dto/update-channel.dto';

@UseGuards(JwtAuthGuard)
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  findMine(@CurrentUser() user: User) {
    return this.conversationsService.findAllByUserId(user.id);
  }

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

  // Hai route channel phải khai báo trước ':id', nếu không 'channels' bị hiểu là một id.
  @Get('channels')
  findPublicChannels(@CurrentUser() user: User) {
    return this.conversationsService.findPublicChannels(user.id);
  }

  @Post('channels')
  createChannel(@Body() dto: CreateChannelDto, @CurrentUser() user: User) {
    return this.conversationsService.createChannel(user.id, dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.conversationsService.findOneForUser(id, user.id);
  }

  @Patch(':id')
  updateChannel(
    @Param('id') id: string,
    @Body() dto: UpdateChannelDto,
    @CurrentUser() user: User,
  ) {
    return this.conversationsService.updateChannel(user.id, id, dto);
  }

  @Post(':id/join')
  join(@Param('id') id: string, @CurrentUser() user: User) {
    return this.conversationsService.joinChannel(user.id, id);
  }

  @Post(':id/leave')
  leave(@Param('id') id: string, @CurrentUser() user: User) {
    return this.conversationsService.leaveChannel(user.id, id);
  }

  @Post(':id/members')
  addMembers(
    @Param('id') id: string,
    @Body() dto: AddMembersDto,
    @CurrentUser() user: User,
  ) {
    return this.conversationsService.addMembers(user.id, id, dto);
  }

  @Delete(':id/members/:userId')
  removeMember(
    @Param('id') id: string,
    @Param('userId') targetId: string,
    @CurrentUser() user: User,
  ) {
    return this.conversationsService.removeMember(user.id, id, targetId);
  }

  @Put(':id/admins/:userId')
  addAdmin(
    @Param('id') id: string,
    @Param('userId') targetId: string,
    @CurrentUser() user: User,
  ) {
    return this.conversationsService.setAdmin(user.id, id, targetId, true);
  }

  @Delete(':id/admins/:userId')
  removeAdmin(
    @Param('id') id: string,
    @Param('userId') targetId: string,
    @CurrentUser() user: User,
  ) {
    return this.conversationsService.setAdmin(user.id, id, targetId, false);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.conversationsService.remove(id, user.id);
  }
}
