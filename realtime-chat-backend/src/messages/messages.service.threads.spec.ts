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

  it('findJoinedThreads: thread có trả lời mới nhất đứng đầu, mỗi thread một lần', async () => {
    const OLD_ROOT_ID = '44444444-4444-4444-8444-444444444444';
    const at = (time: string) => new Date(`2026-01-01T${time}:00.000Z`);
    const oldRoot = row(OLD_ROOT_ID, null, ME);
    const root = row(ROOT_ID, null, OTHER);
    const replies = [
      { ...row('r1', OLD_ROOT_ID, OTHER), createdAt: at('01:00') },
      { ...row('r2', ROOT_ID, ME), createdAt: at('02:00') },
      { ...row('r3', ROOT_ID, ME), createdAt: at('03:00') },
    ];
    messageRepository.find
      .mockResolvedValueOnce(replies)
      .mockResolvedValueOnce([oldRoot, root, ...replies])
      .mockResolvedValueOnce([oldRoot, root]);

    const { threads, hasMore } = await service.findJoinedThreads(
      [CONVERSATION_ID],
      ME,
    );

    expect(threads.map((thread) => thread.id)).toEqual([ROOT_ID, OLD_ROOT_ID]);
    expect(threads[0].thread.replyCount).toBe(2);
    expect(hasMore).toBe(false);
  });

  it('findJoinedThreads: không ở đoạn chat nào thì không truy vấn', async () => {
    await expect(service.findJoinedThreads([], ME)).resolves.toEqual({
      threads: [],
      hasMore: false,
    });
    expect(messageRepository.find).not.toHaveBeenCalled();
  });

  it('findJoinedThreads: 55 thread thì trang đầu 50, trang sau đủ 5 còn lại', async () => {
    const roots = Array.from({ length: 55 }, (_, i) =>
      row(`root-${i}`, null, ME),
    );
    const replies = roots.map((root, i) => ({
      ...row(`reply-${i}`, root.id, OTHER),
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    }));
    const mockPage = () =>
      messageRepository.find
        .mockResolvedValueOnce(replies)
        .mockResolvedValueOnce(replies)
        .mockResolvedValueOnce(roots);

    mockPage();
    const first = await service.findJoinedThreads([CONVERSATION_ID], ME);
    mockPage();
    const second = await service.findJoinedThreads(
      [CONVERSATION_ID],
      ME,
      first.threads[49].thread.lastReplyAt,
    );

    expect([first.threads.length, first.hasMore]).toEqual([50, true]);
    expect([second.threads.length, second.hasMore]).toEqual([5, false]);
    const ids = [...first.threads, ...second.threads].map(({ id }) => id);
    expect(new Set(ids).size).toBe(55);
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
