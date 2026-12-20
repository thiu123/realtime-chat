import {
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

import { ModerationService } from './moderation.service';
import { ReportReason } from './entities/user-report.entity';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; xem messages.service.spec.ts.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MESSAGE_ID = '22222222-2222-4222-8222-222222222222';
const CONVERSATION_ID = '11111111-1111-4111-8111-111111111111';

describe('ModerationService', () => {
  let service: ModerationService;
  const blockRepository = {
    find: jest.fn(),
    save: jest.fn(),
    create: jest.fn((value: unknown) => value),
    delete: jest.fn(),
    count: jest.fn(),
  };
  const reportRepository = {
    count: jest.fn(),
    save: jest.fn(),
    create: jest.fn((value: unknown) => value),
  };
  const userRepository = { exists: jest.fn() };
  const messagesService = { findOne: jest.fn() };
  const conversationsService = { findOneForUser: jest.fn() };

  beforeEach(() => {
    jest.resetAllMocks();
    blockRepository.create.mockImplementation((value: unknown) => value);
    reportRepository.create.mockImplementation((value: unknown) => value);
    userRepository.exists.mockResolvedValue(true);
    reportRepository.count.mockResolvedValue(0);
    service = new ModerationService(
      blockRepository as never,
      reportRepository as never,
      userRepository as never,
      messagesService as never,
      conversationsService as never,
    );
  });

  describe('block / unblock', () => {
    it('không tự chặn chính mình', async () => {
      await expect(service.block(ME, ME)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(blockRepository.save).not.toHaveBeenCalled();
    });

    it('người bị chặn không tồn tại thì 404', async () => {
      userRepository.exists.mockResolvedValue(false);

      await expect(service.block(ME, OTHER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('chặn thành công', async () => {
      await expect(service.block(ME, OTHER)).resolves.toEqual({
        userId: OTHER,
        blocked: true,
      });
      expect(blockRepository.save).toHaveBeenCalledWith({
        blockerId: ME,
        blockedId: OTHER,
      });
    });

    it('đã chặn từ trước (khoá chính trùng) thì không coi là lỗi', async () => {
      const duplicate = new QueryFailedError('INSERT', [], new Error('dup'));
      (duplicate as { driverError: unknown }).driverError = {
        code: 'ER_DUP_ENTRY',
      };
      blockRepository.save.mockRejectedValue(duplicate);

      await expect(service.block(ME, OTHER)).resolves.toMatchObject({
        blocked: true,
      });
    });

    it('bỏ chặn xoá đúng dòng của mình', async () => {
      await expect(service.unblock(ME, OTHER)).resolves.toEqual({
        userId: OTHER,
        blocked: false,
      });
      expect(blockRepository.delete).toHaveBeenCalledWith({
        blockerId: ME,
        blockedId: OTHER,
      });
    });
  });

  describe('isBlockedBetween', () => {
    it('kiểm tra cả hai chiều', async () => {
      blockRepository.count.mockResolvedValue(1);

      await expect(service.isBlockedBetween(ME, OTHER)).resolves.toBe(true);
      expect(blockRepository.count).toHaveBeenCalledWith({
        where: [
          { blockerId: ME, blockedId: OTHER },
          { blockerId: OTHER, blockedId: ME },
        ],
      });
    });

    it('không bên nào chặn thì false', async () => {
      blockRepository.count.mockResolvedValue(0);

      await expect(service.isBlockedBetween(ME, OTHER)).resolves.toBe(false);
    });

    it('id không phải UUID thì false, không truy vấn', async () => {
      await expect(service.isBlockedBetween(ME, 'abc')).resolves.toBe(false);
      expect(blockRepository.count).not.toHaveBeenCalled();
    });
  });

  describe('report', () => {
    const dto = { userId: OTHER, reason: ReportReason.SPAM };

    it('không tự báo cáo chính mình', async () => {
      await expect(
        service.report(ME, { ...dto, userId: ME }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lưu báo cáo, bỏ khoảng trắng ghi chú', async () => {
      await expect(
        service.report(ME, { ...dto, details: '  làm phiền  ' }),
      ).resolves.toEqual({ message: expect.any(String) as string });

      expect(reportRepository.save).toHaveBeenCalledWith({
        reporterId: ME,
        reportedUserId: OTHER,
        messageId: null,
        reason: ReportReason.SPAM,
        details: 'làm phiền',
      });
    });

    it('tin nhắn kèm theo phải là của người bị báo cáo', async () => {
      messagesService.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        senderId: ME,
      });

      await expect(
        service.report(ME, { ...dto, messageId: MESSAGE_ID }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(reportRepository.save).not.toHaveBeenCalled();
    });

    it('người báo cáo phải là thành viên cuộc trò chuyện chứa tin (không thì 404)', async () => {
      messagesService.findOne.mockResolvedValue({
        id: MESSAGE_ID,
        conversationId: CONVERSATION_ID,
        senderId: OTHER,
      });
      conversationsService.findOneForUser.mockRejectedValue(
        new NotFoundException(),
      );

      await expect(
        service.report(ME, { ...dto, messageId: MESSAGE_ID }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(conversationsService.findOneForUser).toHaveBeenCalledWith(
        CONVERSATION_ID,
        ME,
      );
      expect(reportRepository.save).not.toHaveBeenCalled();
    });

    it('gửi quá nhiều báo cáo trong một giờ thì 429', async () => {
      reportRepository.count.mockResolvedValue(10);

      const error: unknown = await service
        .report(ME, dto)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect(reportRepository.save).not.toHaveBeenCalled();
    });
  });
});
