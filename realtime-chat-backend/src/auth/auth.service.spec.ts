import { createHash } from 'node:crypto';

import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

import { REFRESH_REUSE_GRACE_MS } from './auth.constants';
import { AuthService } from './auth.service';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; xem messages.service.spec.ts.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const USER = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'a@test.vn',
  name: 'A',
  avatar: null,
  statusEmoji: null,
  statusText: null,
};
const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

describe('AuthService: refresh token và đổi mật khẩu', () => {
  let service: AuthService;
  const usersService = {
    findById: jest.fn(),
    findOne: jest.fn(),
    findByIdWithPassword: jest.fn(),
    updatePassword: jest.fn(),
    anonymize: jest.fn(),
  };
  const jwtService = { sign: jest.fn(() => 'access-token') };
  const conversationsService = {
    joinDefaultChannel: jest.fn().mockResolvedValue(undefined),
    leaveAllChannels: jest.fn(),
  };
  const refreshRepository = {
    findOne: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    save: jest.fn(),
    create: jest.fn((value: unknown) => value),
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jwtService.sign.mockReturnValue('access-token');
    refreshRepository.create.mockImplementation((value: unknown) => value);
    refreshRepository.update.mockResolvedValue({ affected: 1 });
    usersService.findById.mockResolvedValue(USER);
    usersService.findOne.mockResolvedValue(USER);
    service = new AuthService(
      usersService as never,
      jwtService as never,
      refreshRepository as never,
      conversationsService as never,
    );
  });

  const stored = (override: Record<string, unknown> = {}) => ({
    id: 'row-1',
    userId: USER.id,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...override,
  });

  describe('refresh', () => {
    it('token lạ thì 401', async () => {
      refreshRepository.findOne.mockResolvedValue(null);

      await expect(service.refresh('abc')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('tra database bằng bản băm sha256, không bằng token thô', async () => {
      refreshRepository.findOne.mockResolvedValue(null);

      await service.refresh('abc').catch(() => undefined);

      expect(refreshRepository.findOne).toHaveBeenCalledWith({
        where: { tokenHash: sha256('abc') },
      });
    });

    it('token hợp lệ: thu hồi token cũ rồi cấp cặp mới (và chỉ lưu bản băm của token mới)', async () => {
      refreshRepository.findOne.mockResolvedValue(stored());

      const result = await service.refresh('abc');

      expect(refreshRepository.update).toHaveBeenCalledWith(
        { id: 'row-1', revokedAt: expect.anything() as unknown },
        { revokedAt: expect.any(Date) as Date },
      );
      expect(result.access_token).toBe('access-token');
      expect(result.user.id).toBe(USER.id);
      expect(result.refresh_token).toEqual(expect.any(String));
      expect(result.refresh_token).not.toBe('abc');

      const saved = refreshRepository.create.mock.calls[0][0] as {
        tokenHash: string;
      };
      expect(saved.tokenHash).toBe(sha256(result.refresh_token));
    });

    it('hết hạn thì 401', async () => {
      refreshRepository.findOne.mockResolvedValue(
        stored({ expiresAt: new Date(Date.now() - 1) }),
      );

      await expect(service.refresh('abc')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(refreshRepository.save).not.toHaveBeenCalled();
    });

    it('hai request cùng đổi một token: request thua (affected = 0) bị từ chối, không cấp token', async () => {
      refreshRepository.findOne.mockResolvedValue(stored());
      refreshRepository.update.mockResolvedValue({ affected: 0 });

      await expect(service.refresh('abc')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(refreshRepository.save).not.toHaveBeenCalled();
    });

    it('token vừa bị thu hồi (hai tab đổi cùng lúc): từ chối nhưng KHÔNG thu hồi cả phiên', async () => {
      refreshRepository.findOne.mockResolvedValue(
        stored({ revokedAt: new Date(Date.now() - 1000) }),
      );

      await expect(service.refresh('abc')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(refreshRepository.update).not.toHaveBeenCalled();
    });

    it('token cũ bị dùng lại sau một lúc lâu: nghi bị đánh cắp, thu hồi mọi phiên của user', async () => {
      refreshRepository.findOne.mockResolvedValue(
        stored({
          revokedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 5000),
        }),
      );

      await expect(service.refresh('abc')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(refreshRepository.update).toHaveBeenCalledWith(
        { userId: USER.id, revokedAt: expect.anything() as unknown },
        { revokedAt: expect.any(Date) as Date },
      );
    });

    it('user đã bị xoá thì 401', async () => {
      refreshRepository.findOne.mockResolvedValue(stored());
      usersService.findById.mockResolvedValue(null);

      await expect(service.refresh('abc')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('thu hồi token và luôn báo thành công', async () => {
      await expect(service.logout('abc')).resolves.toEqual({
        message: expect.any(String) as string,
      });
      expect(refreshRepository.update).toHaveBeenCalledWith(
        { tokenHash: sha256('abc'), revokedAt: expect.anything() as unknown },
        { revokedAt: expect.any(Date) as Date },
      );
    });
  });

  describe('deleteAccount', () => {
    beforeEach(async () => {
      usersService.findByIdWithPassword.mockResolvedValue({
        ...USER,
        password: await bcrypt.hash('matkhau', 4),
      });
    });

    it('sai mật khẩu thì 400 và không đổi gì', async () => {
      await expect(
        service.deleteAccount(USER.id, { password: 'sai' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(conversationsService.leaveAllChannels).not.toHaveBeenCalled();
      expect(usersService.anonymize).not.toHaveBeenCalled();
    });

    it('không rời được channel thì tài khoản còn nguyên', async () => {
      conversationsService.leaveAllChannels.mockRejectedValue(
        new BadRequestException(),
      );

      await expect(
        service.deleteAccount(USER.id, { password: 'matkhau' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(usersService.anonymize).not.toHaveBeenCalled();
    });

    it('đúng mật khẩu thì rời channel và ẩn danh', async () => {
      await service.deleteAccount(USER.id, { password: 'matkhau' });

      expect(conversationsService.leaveAllChannels).toHaveBeenCalledWith(
        USER.id,
      );
      expect(usersService.anonymize).toHaveBeenCalledWith(USER.id);
    });

    it('token của tài khoản đã xoá không còn dùng được', async () => {
      usersService.findById.mockResolvedValue({
        ...USER,
        deletedAt: new Date(),
      });

      await expect(service.validateUser(USER.id)).resolves.toBeNull();
    });
  });

  describe('changePassword', () => {
    let currentHash: string;
    beforeAll(async () => {
      currentHash = await bcrypt.hash('matkhau-cu', 4);
    });

    beforeEach(() => {
      usersService.findByIdWithPassword.mockResolvedValue({
        ...USER,
        password: currentHash,
      });
    });

    it('sai mật khẩu hiện tại thì 400 (không phải 401) và không đổi gì', async () => {
      await expect(
        service.changePassword(USER.id, {
          currentPassword: 'sai',
          newPassword: 'matkhau-moi',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(usersService.updatePassword).not.toHaveBeenCalled();
      expect(refreshRepository.update).not.toHaveBeenCalled();
    });

    it('mật khẩu mới trùng mật khẩu cũ thì 400', async () => {
      await expect(
        service.changePassword(USER.id, {
          currentPassword: 'matkhau-cu',
          newPassword: 'matkhau-cu',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(usersService.updatePassword).not.toHaveBeenCalled();
    });

    it('thành công: lưu bản băm mới, thu hồi mọi refresh token cũ, trả cặp token mới', async () => {
      const result = await service.changePassword(USER.id, {
        currentPassword: 'matkhau-cu',
        newPassword: 'matkhau-moi',
      });

      const [id, newHash] = usersService.updatePassword.mock.calls[0] as [
        string,
        string,
      ];
      expect(id).toBe(USER.id);
      expect(newHash).not.toBe('matkhau-moi');
      expect(await bcrypt.compare('matkhau-moi', newHash)).toBe(true);

      expect(refreshRepository.update).toHaveBeenCalledWith(
        { userId: USER.id, revokedAt: expect.anything() as unknown },
        { revokedAt: expect.any(Date) as Date },
      );
      expect(result.access_token).toBe('access-token');
      expect(result.refresh_token).toEqual(expect.any(String));
      expect(JSON.stringify(result)).not.toContain('password');
    });
  });
});
