import { BadRequestException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

import { MessagesService } from './messages.service';

// Xem giải thích ở messages.service.spec.ts: @nestjs/typeorm v12 là ESM nên jest không đọc được.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const MESSAGE_ID = '11111111-1111-4111-8111-111111111111';
const ME = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';

/** Một dòng reaction giả, đủ các cột mà service đọc. */
const reaction = (userId: string, emoji: string) => ({
  messageId: MESSAGE_ID,
  userId,
  emoji,
});

describe('MessagesService.toggleReaction', () => {
  let service: MessagesService;
  const reactionRepository = {
    find: jest.fn(),
    save: jest.fn(),
    create: jest.fn((row: unknown) => row),
    delete: jest.fn(),
  };

  beforeEach(() => {
    jest.resetAllMocks();
    reactionRepository.create.mockImplementation((row: unknown) => row);
    service = new MessagesService(
      {} as never,
      {} as never,
      reactionRepository as never,
    );
  });

  it('từ chối giá trị không phải emoji và không đụng tới database', async () => {
    await expect(
      service.toggleReaction(MESSAGE_ID, ME, 'hello'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reactionRepository.find).not.toHaveBeenCalled();
    expect(reactionRepository.save).not.toHaveBeenCalled();
  });

  it('chưa thả thì thêm dòng mới, người gửi lấy từ tham số chứ không từ nơi nào khác', async () => {
    const after = [reaction(ME, '👍')];
    reactionRepository.find
      .mockResolvedValueOnce([]) // trạng thái trước khi thả
      .mockResolvedValueOnce(after); // danh sách trả về sau khi thả

    const result = await service.toggleReaction(MESSAGE_ID, ME, '👍');

    expect(reactionRepository.save).toHaveBeenCalledWith({
      messageId: MESSAGE_ID,
      userId: ME,
      emoji: '👍',
    });
    expect(reactionRepository.delete).not.toHaveBeenCalled();
    expect(result).toBe(after);
  });

  it('đã thả đúng emoji đó rồi thì gỡ ra', async () => {
    reactionRepository.find
      .mockResolvedValueOnce([reaction(ME, '👍')])
      .mockResolvedValueOnce([]);

    const result = await service.toggleReaction(MESSAGE_ID, ME, '👍');

    expect(reactionRepository.delete).toHaveBeenCalledWith({
      messageId: MESSAGE_ID,
      userId: ME,
      emoji: '👍',
    });
    expect(reactionRepository.save).not.toHaveBeenCalled();
    expect(result).toEqual([]);
  });

  it('người khác đã thả cùng emoji thì vẫn thêm dòng của mình, không gỡ của họ', async () => {
    reactionRepository.find
      .mockResolvedValueOnce([reaction(OTHER, '👍')])
      .mockResolvedValueOnce([]);

    await service.toggleReaction(MESSAGE_ID, ME, '👍');

    expect(reactionRepository.save).toHaveBeenCalledTimes(1);
    expect(reactionRepository.delete).not.toHaveBeenCalled();
  });

  it('chặn khi tin nhắn đã đủ 20 loại emoji, nhưng vẫn cho thả thêm vào loại có sẵn', async () => {
    const twentyKinds = Array.from({ length: 20 }, (_, index) =>
      reaction(OTHER, String.fromCodePoint(0x1f600 + index)),
    );

    // Loại thứ 21: bị chặn.
    reactionRepository.find.mockResolvedValueOnce(twentyKinds);
    await expect(
      service.toggleReaction(MESSAGE_ID, ME, '🎉'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reactionRepository.save).not.toHaveBeenCalled();

    // Cùng loại đã có: không tăng số loại nên được phép.
    reactionRepository.find
      .mockResolvedValueOnce(twentyKinds)
      .mockResolvedValueOnce(twentyKinds);
    await service.toggleReaction(MESSAGE_ID, ME, twentyKinds[0].emoji);
    expect(reactionRepository.save).toHaveBeenCalledTimes(1);
  });

  it('bấm trùng thật nhanh (lỗi khoá chính trùng) thì không coi là lỗi', async () => {
    const duplicate = Object.assign(
      new QueryFailedError('INSERT', [], new Error('dup')),
      {},
    );
    (duplicate as { driverError: unknown }).driverError = {
      code: 'ER_DUP_ENTRY',
    };

    reactionRepository.find
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([reaction(ME, '👍')]);
    reactionRepository.save.mockRejectedValue(duplicate);

    await expect(service.toggleReaction(MESSAGE_ID, ME, '👍')).resolves.toEqual(
      [reaction(ME, '👍')],
    );
  });

  it('lỗi database khác vẫn được ném ra ngoài', async () => {
    reactionRepository.find.mockResolvedValueOnce([]);
    reactionRepository.save.mockRejectedValue(new Error('mất kết nối'));

    await expect(service.toggleReaction(MESSAGE_ID, ME, '👍')).rejects.toThrow(
      'mất kết nối',
    );
  });
});
