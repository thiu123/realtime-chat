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
const CAROL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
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
  const adminRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn((value: unknown) => value),
    delete: jest.fn(),
  };

  // Mặc định ALICE (người tạo) là admin duy nhất; test nào cần khác thì gọi lại hàm này.
  function setAdmins(...adminIds: string[]) {
    adminRepository.find.mockResolvedValue(
      adminIds.map((userId) => ({ conversationId: CHANNEL_ID, userId })),
    );
    adminRepository.findOne.mockImplementation(
      (options: { where: { userId: string } }) =>
        Promise.resolve(
          adminIds.includes(options.where.userId)
            ? { conversationId: CHANNEL_ID, userId: options.where.userId }
            : null,
        ),
    );
  }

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
    adminRepository.create.mockImplementation((value: unknown) => value);
    setAdmins(ALICE);
    events = new ConversationEvents();
    service = new ConversationsService(
      conversationRepository as never,
      {} as never,
      userRepository as never,
      adminRepository as never,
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

    it('người tạo mặc định là admin', async () => {
      conversationRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(channel());
      userRepository.find.mockResolvedValue([user(ALICE)]);

      await service.createChannel(ALICE, { name: 'design' });

      expect(adminRepository.save).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userId: ALICE,
      });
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

    it('admin duy nhất không rời được (400)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await expect(
        service.leaveChannel(ALICE, CHANNEL_ID),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(conversationRepository.save).not.toHaveBeenCalled();
    });

    it('còn admin khác thì admin rời được', async () => {
      setAdmins(ALICE, BOB);
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await service.leaveChannel(ALICE, CHANNEL_ID);

      expect(savedMemberIds()).toEqual([BOB]);
      expect(adminRepository.delete).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userId: ALICE,
      });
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

  describe('updateChannel', () => {
    it('thành viên thường không sửa được (403)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await expect(
        service.updateChannel(BOB, CHANNEL_ID, { description: 'x' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(conversationRepository.save).not.toHaveBeenCalled();
    });

    it('admin sửa được', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await service.updateChannel(ALICE, CHANNEL_ID, { description: 'mới' });

      expect(conversationRepository.save).toHaveBeenCalled();
    });
  });

  describe('addMembers', () => {
    it('channel công khai: thành viên thường được mời', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );
      userRepository.find.mockResolvedValue([user(CAROL)]);

      await service.addMembers(BOB, CHANNEL_ID, { userIds: [CAROL] });

      expect(savedMemberIds()).toEqual([ALICE, BOB, CAROL]);
    });

    it('channel riêng tư: thành viên thường không được mời (403)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ isPrivate: true, participants: [user(ALICE), user(BOB)] }),
      );

      await expect(
        service.addMembers(BOB, CHANNEL_ID, { userIds: [CAROL] }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('removeMember', () => {
    const members = () => [user(ALICE), user(BOB), user(CAROL)];

    it('thành viên thường không gỡ được ai (403)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: members() }),
      );

      await expect(
        service.removeMember(BOB, CHANNEL_ID, CAROL),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('admin gỡ được người khác và báo người bị gỡ', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: members() }),
      );
      const removed = jest.fn();
      events.onRemoved(removed);

      await service.removeMember(ALICE, CHANNEL_ID, BOB);

      expect(savedMemberIds()).toEqual([ALICE, CAROL]);
      expect(removed).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userIds: [BOB],
      });
    });

    it('admin gỡ được cả admin khác', async () => {
      setAdmins(ALICE, BOB);
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: members() }),
      );

      await service.removeMember(ALICE, CHANNEL_ID, BOB);

      expect(savedMemberIds()).toEqual([ALICE, CAROL]);
      expect(adminRepository.delete).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userId: BOB,
      });
    });

    it('không tự gỡ chính mình (400)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: members() }),
      );

      await expect(
        service.removeMember(ALICE, CHANNEL_ID, ALICE),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('người không ở trong channel thì 404', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE)] }),
      );

      await expect(
        service.removeMember(ALICE, CHANNEL_ID, BOB),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('setAdmin', () => {
    it('thành viên thường không đổi được quản trị viên (403)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB), user(CAROL)] }),
      );

      await expect(
        service.setAdmin(BOB, CHANNEL_ID, CAROL, true),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('admin thăng chức và hạ chức người khác', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await service.setAdmin(ALICE, CHANNEL_ID, BOB, true);
      expect(adminRepository.save).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userId: BOB,
      });

      setAdmins(ALICE, BOB);
      await service.setAdmin(ALICE, CHANNEL_ID, BOB, false);
      expect(adminRepository.delete).toHaveBeenCalledWith({
        conversationId: CHANNEL_ID,
        userId: BOB,
      });
    });

    it('không hạ chức admin cuối cùng (400)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE), user(BOB)] }),
      );

      await expect(
        service.setAdmin(ALICE, CHANNEL_ID, ALICE, false),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(adminRepository.delete).not.toHaveBeenCalled();
    });

    it('người ngoài channel không thăng chức được (404)', async () => {
      conversationRepository.findOne.mockResolvedValue(
        channel({ participants: [user(ALICE)] }),
      );

      await expect(
        service.setAdmin(ALICE, CHANNEL_ID, BOB, true),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('canModerate', () => {
    it('admin được, thành viên thường thì không', async () => {
      const conversation = channel() as never;

      expect(await service.canModerate(conversation, ALICE)).toBe(true);
      expect(await service.canModerate(conversation, BOB)).toBe(false);
    });

    it('chat 1-1 không có quyền mod', async () => {
      const dm = channel({ type: ConversationType.DIRECT }) as never;

      expect(await service.canModerate(dm, ALICE)).toBe(false);
    });
  });

  describe('remove', () => {
    it('chỉ admin mới được xoá channel', async () => {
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

  describe('leaveAllChannels (xoá tài khoản)', () => {
    const mine = (overrides: Record<string, unknown> = {}) => {
      const item = channel({
        participants: [user(ALICE), user(BOB)],
        ...overrides,
      });
      conversationRepository.find.mockResolvedValue([item]);
      conversationRepository.findOne.mockResolvedValue(item);
    };

    it('là quản trị viên duy nhất thì từ chối và chưa rời channel nào', async () => {
      mine();
      setAdmins(ALICE);

      await expect(service.leaveAllChannels(ALICE)).rejects.toThrow('#design');
      expect(conversationRepository.save).not.toHaveBeenCalled();
    });

    it('rời được cả #general', async () => {
      mine({ name: 'general' });
      setAdmins();

      await service.leaveAllChannels(ALICE);

      expect(savedMemberIds()).toEqual([BOB]);
    });

    it('không đụng tới chat 1-1', async () => {
      mine({ type: ConversationType.DIRECT });
      setAdmins();

      await service.leaveAllChannels(ALICE);

      expect(conversationRepository.save).not.toHaveBeenCalled();
    });
  });
});
