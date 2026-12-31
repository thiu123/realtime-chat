import { BadRequestException, ForbiddenException } from '@nestjs/common';

import { Message, MessageType } from './entities/message.entity';
import { MessagesService } from './messages.service';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; thay decorator InjectRepository bằng hàm rỗng.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const CONVERSATION_ID = '11111111-1111-4111-8111-111111111111';
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MESSAGE_ID = '22222222-2222-4222-8222-222222222222';
const UPLOAD_URL = '/api/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.png';
const FILE_URL = '/api/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.pdf';

describe('MessagesService: tin nhắn mới, tìm kiếm, ghim, chưa đọc', () => {
  let service: MessagesService;
  const messageRepository = {
    create: jest.fn((value: unknown) => value),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const readRepository = {
    create: jest.fn((value: unknown) => value),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const mentionRepository = { delete: jest.fn() };

  beforeEach(() => {
    jest.resetAllMocks();
    messageRepository.create.mockImplementation((value: unknown) => value);
    readRepository.create.mockImplementation((value: unknown) => value);
    messageRepository.save.mockResolvedValue({ id: MESSAGE_ID });
    messageRepository.findOne.mockResolvedValue({ id: MESSAGE_ID });
    service = new MessagesService(
      messageRepository as never,
      readRepository as never,
      {} as never,
      mentionRepository as never,
      {} as never,
    );
  });

  describe('create: kiểm tra từng loại tin', () => {
    const savedValue = () =>
      (messageRepository.create.mock.calls as unknown[][])[0][0] as Record<
        string,
        unknown
      >;

    it('tin chữ: lưu nội dung và bỏ mọi trường đính kèm client lỡ gửi kèm', async () => {
      await service.create(ME, {
        conversationId: CONVERSATION_ID,
        content: 'xin chào',
        fileUrl: FILE_URL,
        imageUrl: UPLOAD_URL,
      });

      expect(savedValue()).toMatchObject({
        type: MessageType.TEXT,
        content: 'xin chào',
        imageUrl: null,
        fileUrl: null,
        fileName: null,
        fileSize: null,
      });
    });

    it('tin chữ rỗng hoặc toàn khoảng trắng bị từ chối', async () => {
      await expect(
        service.create(ME, { conversationId: CONVERSATION_ID, content: '  ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(messageRepository.save).not.toHaveBeenCalled();
    });

    it('nội dung không phải chuỗi (payload WebSocket không qua ValidationPipe) bị từ chối', async () => {
      await expect(
        service.create(ME, {
          conversationId: CONVERSATION_ID,
          content: 123 as never,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('loại tin lạ bị từ chối', async () => {
      await expect(
        service.create(ME, {
          conversationId: CONVERSATION_ID,
          content: 'x',
          type: 'script' as never,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('tin ảnh: nhận đường dẫn đã upload, không cần chữ', async () => {
      await service.create(ME, {
        conversationId: CONVERSATION_ID,
        type: MessageType.IMAGE,
        imageUrl: UPLOAD_URL,
      });

      expect(savedValue()).toMatchObject({
        type: MessageType.IMAGE,
        content: '',
        imageUrl: UPLOAD_URL,
      });
    });

    it.each([
      ['ảnh base64', 'data:image/png;base64,AAAA'],
      ['địa chỉ web bên ngoài', 'https://evil.example/x.png'],
      ['đường dẫn thoát thư mục', '/api/uploads/../../.env'],
      ['thiếu', undefined],
    ])('tin ảnh với %s bị từ chối', async (_name, imageUrl) => {
      await expect(
        service.create(ME, {
          conversationId: CONVERSATION_ID,
          type: MessageType.IMAGE,
          imageUrl,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(messageRepository.save).not.toHaveBeenCalled();
    });

    it('tin tệp: lưu đường dẫn, tên, dung lượng và chú thích', async () => {
      await service.create(ME, {
        conversationId: CONVERSATION_ID,
        type: MessageType.FILE,
        fileUrl: FILE_URL,
        fileName: '  Báo cáo quý 4.pdf ',
        fileSize: 2048,
        content: 'xem giúp mình',
      });

      expect(savedValue()).toMatchObject({
        type: MessageType.FILE,
        content: 'xem giúp mình',
        fileUrl: FILE_URL,
        fileName: 'Báo cáo quý 4.pdf',
        fileSize: 2048,
        imageUrl: null,
      });
    });

    it.each([
      ['thiếu tên', { fileName: '' }],
      ['tên quá dài', { fileName: 'a'.repeat(256) }],
      ['dung lượng âm', { fileSize: -1 }],
      ['dung lượng lẻ', { fileSize: 1.5 }],
      ['dung lượng vượt 10 MB', { fileSize: 10 * 1024 * 1024 + 1 }],
      ['đường dẫn không phải do server cấp', { fileUrl: '/etc/passwd' }],
    ])('tin tệp: %s bị từ chối', async (_name, override) => {
      await expect(
        service.create(ME, {
          conversationId: CONVERSATION_ID,
          type: MessageType.FILE,
          fileUrl: FILE_URL,
          fileName: 'a.pdf',
          fileSize: 10,
          ...override,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(messageRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('trả lời tin nhắn (replyToId)', () => {
    const ORIGINAL_ID = '33333333-3333-4333-8333-333333333333';

    it('không có replyToId thì lưu replyToId = null và không tra tin gốc', async () => {
      await service.create(ME, {
        conversationId: CONVERSATION_ID,
        content: 'xin chào',
      });

      expect(messageRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ replyToId: null }),
      );
      expect(messageRepository.findOne).toHaveBeenCalledTimes(1);
    });

    it('tin gốc nằm cùng cuộc trò chuyện thì lưu replyToId', async () => {
      messageRepository.findOne
        .mockResolvedValueOnce({ id: ORIGINAL_ID })
        .mockResolvedValue({ id: MESSAGE_ID });

      await service.create(ME, {
        conversationId: CONVERSATION_ID,
        content: 'ok nhé',
        replyToId: ORIGINAL_ID,
      });

      expect(messageRepository.findOne).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { id: ORIGINAL_ID, conversationId: CONVERSATION_ID },
        }),
      );
      expect(messageRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ replyToId: ORIGINAL_ID }),
      );
    });

    it('tin gốc không có trong cuộc trò chuyện này thì từ chối, không lưu', async () => {
      messageRepository.findOne.mockResolvedValue(null);

      await expect(
        service.create(ME, {
          conversationId: CONVERSATION_ID,
          content: 'ok nhé',
          replyToId: ORIGINAL_ID,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(messageRepository.save).not.toHaveBeenCalled();
    });

    it('replyToId không phải UUID (payload WebSocket) thì từ chối mà không đụng database', async () => {
      await expect(
        service.create(ME, {
          conversationId: CONVERSATION_ID,
          content: 'ok nhé',
          replyToId: 'abc',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(messageRepository.findOne).not.toHaveBeenCalled();
    });

    it('findOne gắn bản xem trước của tin gốc, cắt ngắn nội dung', async () => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        replyToId: ORIGINAL_ID,
      });
      messageRepository.find.mockResolvedValue([
        { id: ORIGINAL_ID, content: 'a'.repeat(500) },
      ]);

      const message = await service.findOne(MESSAGE_ID);

      expect(message.replyTo?.id).toBe(ORIGINAL_ID);
      expect(message.replyTo?.content).toHaveLength(200);
    });

    it('tin gốc đã bị xoá thì replyTo = null nhưng replyToId vẫn còn', async () => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        replyToId: ORIGINAL_ID,
      });
      messageRepository.find.mockResolvedValue([]);

      const message = await service.findOne(MESSAGE_ID);

      expect(message.replyTo).toBeNull();
      expect(message.replyToId).toBe(ORIGINAL_ID);
    });
  });

  describe('search', () => {
    it('không có cuộc trò chuyện nào hoặc từ khoá rỗng thì trả rỗng, không truy vấn', async () => {
      const empty = { messages: [], hasMore: false };
      await expect(service.search([], 'abc')).resolves.toEqual(empty);
      await expect(service.search([CONVERSATION_ID], '   ')).resolves.toEqual(
        empty,
      );
      expect(messageRepository.find).not.toHaveBeenCalled();
    });

    it('thoát ký tự đặc biệt của LIKE để "50%" không khớp mọi thứ', async () => {
      messageRepository.find.mockResolvedValue([]);

      await service.search([CONVERSATION_ID], ' 50%_a\\b ');

      const options = (
        messageRepository.find.mock.calls as unknown[][]
      )[0][0] as {
        where: Array<{ content?: { value: string } }>;
      };
      expect(options.where[0].content?.value).toBe('%50\\%\\_a\\\\b%');
    });

    it('chỉ tìm trong các cuộc trò chuyện được truyền vào, theo nội dung HOẶC tên tệp, kèm trần số kết quả', async () => {
      messageRepository.find.mockResolvedValue([]);

      await service.search([CONVERSATION_ID], 'hợp đồng', 9999);

      const options = (
        messageRepository.find.mock.calls as unknown[][]
      )[0][0] as {
        where: Array<Record<string, unknown>>;
        select: Record<string, unknown>;
        take: number;
      };
      expect(options.where).toHaveLength(2);
      expect(options.where[0]).toHaveProperty('content');
      expect(options.where[1]).toHaveProperty('fileName');
      expect(options.take).toBe(51);
      expect(options.select).not.toHaveProperty('imageUrl');
    });

    it('còn kết quả thì hasMore = true và bỏ tin dư', async () => {
      messageRepository.find.mockResolvedValue([
        { id: 'a' },
        { id: 'b' },
        { id: 'c' },
      ]);

      await expect(
        service.search([CONVERSATION_ID], 'abc', 2),
      ).resolves.toEqual({
        messages: [{ id: 'a' }, { id: 'b' }],
        hasMore: true,
      });
    });

    it('tin mốc không thuộc đoạn chat của mình thì báo lỗi, không tìm', async () => {
      messageRepository.findOne.mockResolvedValue(null);

      await expect(
        service.search([CONVERSATION_ID], 'abc', 20, MESSAGE_ID),
      ).rejects.toThrow('Không tìm thấy tin nhắn mốc');
      expect(messageRepository.find).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    beforeEach(() => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        senderId: ME,
        content: 'cũ',
      });
    });

    it('đổi nội dung thì lưu thời điểm sửa', async () => {
      await service.update(MESSAGE_ID, ME, 'mới');

      expect(messageRepository.update).toHaveBeenCalledWith(MESSAGE_ID, {
        content: 'mới',
        editedAt: expect.any(Date) as Date,
      });
    });

    it('nội dung y hệt thì không tính là đã sửa', async () => {
      await service.update(MESSAGE_ID, ME, 'cũ');

      expect(messageRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('setPinned', () => {
    const message = (pinnedAt: Date | null) =>
      ({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        pinnedAt,
      }) as Message;

    it('ghim tin chưa ghim: lưu thời điểm và người ghim', async () => {
      messageRepository.findOne.mockResolvedValue(message(null));
      messageRepository.count.mockResolvedValue(3);

      await service.setPinned(MESSAGE_ID, ME, true);

      expect(messageRepository.update).toHaveBeenCalledWith(MESSAGE_ID, {
        pinnedAt: expect.any(Date) as Date,
        pinnedById: ME,
      });
    });

    it('ghim tin đã ghim thì không đổi gì', async () => {
      messageRepository.findOne.mockResolvedValue(message(new Date()));

      await service.setPinned(MESSAGE_ID, ME, true);

      expect(messageRepository.update).not.toHaveBeenCalled();
    });

    it('đã đủ 50 tin ghim thì từ chối', async () => {
      messageRepository.findOne.mockResolvedValue(message(null));
      messageRepository.count.mockResolvedValue(50);

      await expect(
        service.setPinned(MESSAGE_ID, ME, true),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(messageRepository.update).not.toHaveBeenCalled();
    });

    it('bỏ ghim: xoá thời điểm và người ghim', async () => {
      messageRepository.findOne.mockResolvedValue(message(new Date()));

      await service.setPinned(MESSAGE_ID, ME, false);

      expect(messageRepository.update).toHaveBeenCalledWith(MESSAGE_ID, {
        pinnedAt: null,
        pinnedById: null,
      });
    });

    it('bỏ ghim tin chưa ghim thì không đổi gì', async () => {
      messageRepository.findOne.mockResolvedValue(message(null));

      await service.setPinned(MESSAGE_ID, ME, false);

      expect(messageRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('markAsUnreadFrom', () => {
    const read = (id: string, readers: string[]) =>
      Object.assign(new Message(), {
        id,
        reads: readers.map((userId) => ({ messageId: id, userId })),
      });

    it('tin của chính mình thì từ chối', async () => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        senderId: ME,
        createdAt: new Date(),
      });

      await expect(
        service.markAsUnreadFrom(MESSAGE_ID, ME),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(readRepository.delete).not.toHaveBeenCalled();
    });

    it('chỉ xoá lượt đọc của các tin mình ĐÃ đọc, và trả đúng id', async () => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        senderId: OTHER,
        createdAt: new Date(),
      });
      messageRepository.find.mockResolvedValue([
        read('m1', [ME]),
        read('m2', []),
        read('m3', [OTHER, ME]),
      ]);

      const result = await service.markAsUnreadFrom(MESSAGE_ID, ME);

      expect(result).toEqual({
        conversationId: CONVERSATION_ID,
        messageIds: ['m1', 'm3'],
        mentionCount: 0,
      });
      expect(readRepository.delete).toHaveBeenCalledTimes(1);
      const criteria = (
        readRepository.delete.mock.calls as unknown[][]
      )[0][0] as {
        userId: string;
      };
      expect(criteria.userId).toBe(ME);
    });

    it('không có tin nào đang ở trạng thái đã đọc thì không xoá gì', async () => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        senderId: OTHER,
        createdAt: new Date(),
      });
      messageRepository.find.mockResolvedValue([read('m1', [])]);

      const result = await service.markAsUnreadFrom(MESSAGE_ID, ME);

      expect(result.messageIds).toEqual([]);
      expect(readRepository.delete).not.toHaveBeenCalled();
    });
  });
  describe('remove', () => {
    beforeEach(() => {
      messageRepository.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        senderId: OTHER,
      });
    });

    it('xoá tin của người khác thì 403', async () => {
      await expect(service.remove(MESSAGE_ID, ME)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(messageRepository.delete).not.toHaveBeenCalled();
    });

    it('chủ / quản trị viên channel xoá được tin của người khác', async () => {
      const result = await service.remove(MESSAGE_ID, ME, true);

      expect(messageRepository.delete).toHaveBeenCalledWith(MESSAGE_ID);
      expect(result.conversationId).toBe(CONVERSATION_ID);
    });

    it('xoá tin của chính mình', async () => {
      await service.remove(MESSAGE_ID, OTHER);

      expect(messageRepository.delete).toHaveBeenCalledWith(MESSAGE_ID);
    });
  });
});
