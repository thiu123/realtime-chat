import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { ConversationEvents } from './conversation-events';
import { ConversationsService } from './conversations.service';
import { ConversationType } from './entities/conversation.entity';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; xem messages.service.spec.ts.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const ALICE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CHANNEL_ID = '11111111-1111-4111-8111-111111111111';

const user = (id: string) => ({ id, name: id });

function channel(overrides: Record<string, unknown> = {}) {
  return {
    id: CHANNEL_ID,
    type: ConversationType.CHANNEL,
    name: 'design',
    description: null,
    isPrivate: false,
    createdById: ALICE,
    participants: [user(ALICE)],
    ...overrides,
  };
}

describe('ConversationsService: channel', () => {
  let service: ConversationsService;
  let events: ConversationEvents;
  const conversationRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn((value: unknown) => value),
    delete: jest.fn(),
  };
  const userRepository = { find: jest.fn() };

  function savedMemberIds() {
    const [saved] = conversationRepository.save.mock.calls[0] as [
      { participants: { id: string }[] },
    ];

    return saved.participants.map((member) => member.id);
  }

  beforeEach(() => {
    jest.resetAllMocks();
    conversationRepository.create.mockImplementation((value: unknown) => value);
    conversationRepository.save.mockImplementation((value: unknown) =>
      Promise.resolve({ id: CHANNEL_ID, ...(value as object) }),
    );
    events = new ConversationEvents();
    service = new ConversationsService(
      conversationRepository as never,
      {} as never,
      userRepository as never,
      events,
    );
  });

  describe('createChannel', () => {
    it('chuẩn hoá tên (bỏ #, đổi khoảng trắng thành gạch ngang, chữ thường)', async () => {
      conversationRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(channel({ name: 'design-team' }));
      userRepository.find.mockResolvedValue([user(ALICE)]);

      await service.createChannel(ALICE, { name: '  #Design Team ' });

      expect(conversationRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: ConversationType.CHANNEL,
          name: 'design-team',
          createdById: ALICE,
          isPrivate: false,
        }),
      );
    });

    it('tên không hợp lệ thì 400', async () => {
      await expect(
        service.createChannel(ALICE, { name: 'a/b' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('tên đã tồn tại thì 409', async () => {
      conversationRepository.findOne.mockResolvedValue({ id: 'other' });

      await expect(
        service.createChannel(ALICE, { name: 'design' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('báo realtime cho thành viên sau khi tạo', async () => {
      conversationRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(channel());
      userRepository.find.mockResolvedValue([user(ALICE)]);
      const listener = jest.fn();
      events.onUpdated(listener);

      await service.createChannel(ALICE, { name: 'design' });

      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  describe('joinChannel', () => {
    it('channel riêng tư: người ngoài nhận 404', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ isPrivate: true }),
      );

      await expect(service.joinChannel(BOB, CHANNEL_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(conversationRepository.save).not.toHaveBeenCalled();
    });

    it('chat 1-1 không phải channel nên 404', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ type: ConversationType.DIRECT }),
      );

      await expect(service.joinChannel(BOB, CHANNEL_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('channel công khai: thêm người vào', async () => {
      conversationRepository.findOne.mockResolvedValue(channel());
      userRepository.find.mockResolvedValue([user(BOB)]);

      await service.joinChannel(BOB, CHANNEL_ID);

      expect(savedMemberIds()).toEqual([ALICE, BOB]);
    });

    it('đã là thành viên thì không thêm lần nữa', async () => {
      conversationRepository.findOne.mockResolvedValue(channel());

      await service.joinChannel(ALICE, CHANNEL_ID);

      expect(conversationRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('leaveChannel', () => {
    it('không rời được #general', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ name: 'general' }),
      );

      await expect(
        service.leaveChannel(ALICE, CHANNEL_ID),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('người ngoài không rời được (404)', async () => {
      conversationRepository.findOne.mockResolvedValue(channel());

      await expect(
        service.leaveChannel(BOB, CHANNEL_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rời thì gỡ khỏi thành viên và báo người rời', async () => {
      conversationRepository.findOne
        .mockResolvedValueOnce(
          channel({ participants: [user(ALICE), user(BOB)] }),
        )
        .mockResolvedValueOnce(channel({ participants: [user(ALICE)] }));
      const removed = jest.fn();
      events.onRemoved(removed);

      await service.leaveChannel(BOB, CHANNEL_ID);

      expect(savedMemberIds()).toEqual([ALICE]);
      expect(removed).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userIds: [BOB],
      });
    });
  });

  describe('remove', () => {
    it('chỉ người tạo mới được xoá channel', async () => {
      conversationRepository.find.mockResolvedValue([{ id: CHANNEL_ID }]);
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await expect(service.remove(CHANNEL_ID, BOB)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(conversationRepository.delete).not.toHaveBeenCalled();
    });

    it('không xoá được #general', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ name: 'general' }),
      );

      await expect(service.remove(CHANNEL_ID, ALICE)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('createOrGet', () => {
    it('không dùng nhầm channel làm chat 1-1 giữa hai người', async () => {
      const sharedChannel = channel({
        participants: [user(ALICE), user(BOB)],
      });
      conversationRepository.find
        .mockResolvedValueOnce([{ id: CHANNEL_ID }])
        .mockResolvedValueOnce([sharedChannel]);
      userRepository.find.mockResolvedValue([user(ALICE), user(BOB)]);
      conversationRepository.findOne.mockResolvedValue({
        id: 'new-dm',
        type: ConversationType.DIRECT,
      });

      const result = await service.createOrGet(ALICE, BOB);

      expect(result).toMatchObject({ id: 'new-dm' });
      expect(conversationRepository.save).toHaveBeenCalled();
    });
  });

  describe('findPublicChannels', () => {
    it('trả số thành viên và cờ isMember', async () => {
      conversationRepository.find.mockResolvedValue([
        channel({ participants: [user(ALICE), user(BOB)] }),
      ]);

      const result = await service.findPublicChannels(BOB);

      expect(result).toEqual([
        {
          id: CHANNEL_ID,
          name: 'design',
          description: null,
          memberCount: 2,
          isMember: true,
        },
      ]);
    });
  });
});
