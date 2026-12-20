import { NotFoundException } from '@nestjs/common';
import { LessThan } from 'typeorm';

import { Message } from './entities/message.entity';
import { MessagesService } from './messages.service';

// @nestjs/typeorm v12 chỉ có bản ESM nên jest (đang chạy CommonJS) không đọc được.
// Service chỉ dùng mỗi decorator InjectRepository từ đó; test tự truyền repository giả
// vào constructor nên thay decorator bằng hàm rỗng là đủ.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const CONVERSATION_ID = '11111111-1111-4111-8111-111111111111';
const CURSOR_ID = '22222222-2222-4222-8222-222222222222';

/** Tạo n tin giả xếp MỚI -> CŨ, đúng thứ tự mà `find(order: DESC)` trả về. */
function newestFirst(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `msg-${count - index}`,
  })) as Message[];
}

describe('MessagesService.findByConversation', () => {
  let service: MessagesService;
  const messageRepository = { find: jest.fn(), findOne: jest.fn() };

  beforeEach(() => {
    jest.resetAllMocks();
    service = new MessagesService(
      messageRepository as never,
      {} as never,
      {} as never,
    );
  });

  it('trả về rỗng và không đụng tới database nếu conversationId không phải UUID', async () => {
    await expect(service.findByConversation('abc')).resolves.toEqual({
      messages: [],
      hasMore: false,
    });
    expect(messageRepository.find).not.toHaveBeenCalled();
  });

  it('lấy dư 1 tin: đủ limit + 1 thì hasMore = true, bỏ tin dư và xếp cũ -> mới', async () => {
    messageRepository.find.mockResolvedValue(newestFirst(4)); // msg-4 ... msg-1

    const result = await service.findByConversation(CONVERSATION_ID, {
      limit: 3,
    });

    expect(messageRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 4,
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
    );
    expect(result.hasMore).toBe(true);
    // msg-1 là tin dư (cũ nhất) bị bỏ; còn lại đảo thành cũ -> mới.
    expect(result.messages.map((message) => message.id)).toEqual([
      'msg-2',
      'msg-3',
      'msg-4',
    ]);
  });

  it('ít hơn hoặc đúng limit tin thì hasMore = false', async () => {
    messageRepository.find.mockResolvedValue(newestFirst(3));

    const result = await service.findByConversation(CONVERSATION_ID, {
      limit: 3,
    });

    expect(result.hasMore).toBe(false);
    expect(result.messages).toHaveLength(3);
  });

  it('không có before thì chỉ lọc theo cuộc trò chuyện, mặc định 30 tin', async () => {
    messageRepository.find.mockResolvedValue([]);

    await service.findByConversation(CONVERSATION_ID);

    expect(messageRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversationId: CONVERSATION_ID },
        take: 31,
      }),
    );
    expect(messageRepository.findOne).not.toHaveBeenCalled();
  });

  it('có before thì lọc "cũ hơn mốc", so tiếp theo id khi createdAt trùng nhau', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    messageRepository.findOne.mockResolvedValue({ id: CURSOR_ID, createdAt });
    messageRepository.find.mockResolvedValue([]);

    await service.findByConversation(CONVERSATION_ID, { before: CURSOR_ID });

    // Mốc phải thuộc đúng cuộc trò chuyện này.
    expect(messageRepository.findOne).toHaveBeenCalledWith({
      where: { id: CURSOR_ID, conversationId: CONVERSATION_ID },
    });
    expect(messageRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: [
          { conversationId: CONVERSATION_ID, createdAt: LessThan(createdAt) },
          {
            conversationId: CONVERSATION_ID,
            createdAt,
            id: LessThan(CURSOR_ID),
          },
        ],
      }),
    );
  });

  it('ném 404 nếu tin mốc không tồn tại (đã bị xoá hoặc thuộc cuộc trò chuyện khác)', async () => {
    messageRepository.findOne.mockResolvedValue(null);

    await expect(
      service.findByConversation(CONVERSATION_ID, { before: CURSOR_ID }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(messageRepository.find).not.toHaveBeenCalled();
  });
});
