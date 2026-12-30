import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BadRequestException } from '@nestjs/common';

import { User } from './entities/user.entity';
import { UserEvents } from './user-events';
import { UsersService } from './users.service';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; xem messages.service.spec.ts.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const ALICE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UPLOADED = '/api/uploads/11111111-1111-4111-8111-111111111111';

describe('UsersService: hồ sơ và xoá tài khoản', () => {
  const manager = { delete: jest.fn(), update: jest.fn() };
  const repository = {
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    manager: {
      transaction: (work: (m: typeof manager) => Promise<void>) =>
        work(manager),
    },
  };
  const onUpdated = jest.fn();
  let service: UsersService;

  beforeEach(() => {
    jest.resetAllMocks();
    repository.findOne.mockResolvedValue({ id: ALICE, name: 'Alice' });
    const events = new UserEvents();
    events.onUpdated(onUpdated);
    service = new UsersService(repository as never, events);
  });

  it('đổi tên: cắt khoảng trắng và báo realtime', async () => {
    await service.update(ALICE, { name: '  Alice  ' });

    expect(repository.update).toHaveBeenCalledWith(ALICE, { name: 'Alice' });
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('tên toàn khoảng trắng thì từ chối', async () => {
    await expect(service.update(ALICE, { name: '   ' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it.each([
    'data:image/png;base64,AAAA',
    'https://evil.test/a.png',
    `${UPLOADED}.pdf`,
  ])('từ chối avatar không phải ảnh đã tải lên: %s', async (avatar) => {
    await expect(service.update(ALICE, { avatar })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it.each([
    [`${UPLOADED}.webp`, `${UPLOADED}.webp`],
    ['', null],
  ])('nhận avatar "%s"', async (avatar, saved) => {
    await service.update(ALICE, { avatar });

    expect(repository.update).toHaveBeenCalledWith(ALICE, { avatar: saved });
  });

  it('xoá tài khoản: ẩn danh thay vì xoá dòng user', async () => {
    await service.anonymize(ALICE);

    expect(manager.update).toHaveBeenCalledWith(
      User,
      ALICE,
      expect.objectContaining({
        name: 'Deleted user',
        email: `deleted-${ALICE}@deleted.invalid`,
        password: '',
        avatar: null,
        deletedAt: expect.any(Date) as Date,
      }),
    );
    expect(manager.delete).not.toHaveBeenCalledWith(User, expect.anything());
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('khởi động: chuyển avatar base64 sang tệp, định dạng lạ thì giữ nguyên', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'avatars-'));
    process.env.UPLOAD_DIR = dir;
    try {
      repository.find.mockResolvedValue([
        { id: ALICE, avatar: `data:image/png;base64,${btoa('pixel')}` },
        { id: 'other', avatar: 'data:image/svg+xml;base64,AAAA' },
      ]);

      await service.onModuleInit();

      expect(repository.update).toHaveBeenCalledTimes(1);
      const [id, { avatar }] = repository.update.mock.calls[0] as [
        string,
        { avatar: string },
      ];
      expect(id).toBe(ALICE);
      const file = join(dir, avatar.replace('/api/uploads/', ''));
      expect(readFileSync(file, 'utf8')).toBe('pixel');
    } finally {
      delete process.env.UPLOAD_DIR;
      rmSync(dir, { recursive: true });
    }
  });
});
