import { BadRequestException } from '@nestjs/common';
import { IsNull } from 'typeorm';

import { MessagesService } from './messages.service';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; thay decorator InjectRepository bằng hàm rỗng.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const CONVERSATION_ID = '11111111-1111-4111-8111-111111111111';
const ROOT_ID = '22222222-2222-4222-8222-222222222222';
const REPLY_ID = '33333333-3333-4333-8333-333333333333';
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const row = (id: string, threadId: string | null, senderId: string) => ({
  id,
  threadId,
  senderId,
  conversationId: CONVERSATION_ID,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
});

describe('MessagesService: thread', () => {
  let service: MessagesService;
  const messageRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    delete: jest.fn(),
  };
  const readRepository = { create: jest.fn(), save: jest.fn() };

  beforeEach(() => {
    jest.resetAllMocks();
    messageRepository.create.mockImplementation((value: unknown) => value);
    service = new MessagesService(
      messageRepository as never,
      readRepository as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });

  it('trả lời trong thread: lưu threadId và kèm tóm tắt của thread', async () => {
    const root = row(ROOT_ID, null, OTHER);
    const reply = row(REPLY_ID, ROOT_ID, ME);
    messageRepository.findOne
      .mockResolvedValueOnce(root)
      .mockResolvedValueOnce(reply);
    messageRepository.save.mockResolvedValue(reply);
    messageRepository.find.mockResolvedValue([root, reply]);

    const message = await service.create(ME, {
      conversationId: CONVERSATION_ID,
      content: 'trả lời',
      threadId: ROOT_ID,
    });

    // Lọc theo đoạn chat và threadId null: chặn thread của đoạn khác và thread lồng nhau.
    expect(messageRepository.findOne).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          id: ROOT_ID,
          conversationId: CONVERSATION_ID,
          threadId: IsNull(),
        },
      }),
    );
    expect(messageRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ threadId: ROOT_ID }),
    );
    expect(message.thread).toEqual({
      replyCount: 1,
      lastReplyAt: reply.createdAt,
      userIds: [OTHER, ME],
    });
  });

  it.each([
    ['không phải UUID', 'abc'],
    ['không tìm thấy', ROOT_ID],
  ])('tin gốc %s thì từ chối', async (_name, threadId) => {
    messageRepository.findOne.mockResolvedValue(null);

    await expect(
      service.create(ME, {
        conversationId: CONVERSATION_ID,
        content: 'x',
        threadId,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(messageRepository.save).not.toHaveBeenCalled();
  });

  it('findThread trả tin gốc trước rồi tới các tin trả lời', async () => {
    const root = row(ROOT_ID, null, OTHER);
    const reply = row(REPLY_ID, ROOT_ID, ME);
    messageRepository.findOne.mockResolvedValue(root);
    messageRepository.find
      .mockResolvedValueOnce([reply])
      .mockResolvedValueOnce([root, reply]);

    const messages = await service.findThread(ROOT_ID);

    expect(messages.map((message) => message.id)).toEqual([ROOT_ID, REPLY_ID]);
    expect(messages[0].thread?.replyCount).toBe(1);
  });

  it('findThread với một tin trả lời thì từ chối', async () => {
    messageRepository.findOne.mockResolvedValue(row(REPLY_ID, ROOT_ID, ME));

    await expect(service.findThread(REPLY_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('xoá tin trả lời cuối cùng thì tóm tắt thread về null', async () => {
    messageRepository.findOne.mockResolvedValue(row(REPLY_ID, ROOT_ID, ME));
    messageRepository.find.mockResolvedValue([row(ROOT_ID, null, OTHER)]);

    const result = await service.remove(REPLY_ID, ME);

    expect(result).toMatchObject({ threadId: ROOT_ID, thread: null });
  });

  it('không đánh dấu chưa đọc được tin trong thread', async () => {
    messageRepository.findOne.mockResolvedValue(row(REPLY_ID, ROOT_ID, OTHER));

    await expect(service.markAsUnreadFrom(REPLY_ID, ME)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
