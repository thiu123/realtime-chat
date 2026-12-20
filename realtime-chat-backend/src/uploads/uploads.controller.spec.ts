import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { JWT_FALLBACK_SECRET } from '../auth/auth.constants';
import { AuthService } from '../auth/auth.service';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { MAX_UPLOAD_BYTES } from './uploads.constants';
import { UploadsController } from './uploads.controller';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; AuthService ở đây là bản giả.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const ALICE = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'a@test' };

/** Chạy multer + ghi đĩa thật (vào thư mục tạm) qua HTTP để kiểm tra cấu hình upload. */
describe('UploadsController', () => {
  let app: INestApplication<App>;
  let token: string;
  let uploadDir: string;

  beforeAll(async () => {
    uploadDir = mkdtempSync(join(tmpdir(), 'chat-uploads-'));
    process.env.UPLOAD_DIR = uploadDir;

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: JWT_FALLBACK_SECRET }),
      ],
      controllers: [UploadsController],
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: AuthService, useValue: { validateUser: () => ALICE } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    token = moduleRef
      .get(JwtService)
      .sign({ sub: ALICE.id, email: ALICE.email });
  });

  afterAll(async () => {
    await app.close();
    delete process.env.UPLOAD_DIR;
    rmSync(uploadDir, { recursive: true, force: true });
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  it('upload không có token -> 401 và không ghi gì ra đĩa', async () => {
    await request(app.getHttpServer())
      .post('/api/uploads')
      .attach('file', Buffer.from('hello'), 'a.txt')
      .expect(401);

    expect(existsSync(uploadDir) ? readdirSync(uploadDir) : []).toHaveLength(0);
  });

  it('không gửi tệp -> 400', async () => {
    await request(app.getHttpServer())
      .post('/api/uploads')
      .set(auth())
      .expect(400);
  });

  it.each(['evil.html', 'evil.svg', 'evil.exe', 'noextension'])(
    'đuôi không cho phép (%s) -> 400, không lưu',
    async (name) => {
      await request(app.getHttpServer())
        .post('/api/uploads')
        .set(auth())
        .attach('file', Buffer.from('x'), name)
        .expect(400);

      expect(readdirSync(uploadDir)).toHaveLength(0);
    },
  );

  it('tệp quá 10 MB -> 413 kèm thông báo tiếng Việt', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/uploads')
      .set(auth())
      .attach('file', Buffer.alloc(MAX_UPLOAD_BYTES + 1), 'big.pdf')
      .expect(413);

    expect(response.body).toMatchObject({
      message: expect.stringContaining('10 MB') as string,
    });
    expect(readdirSync(uploadDir)).toHaveLength(0);
  });

  it('upload thành công: tên trên đĩa là uuid, tên gốc UTF-8 được giữ trong kết quả; tải về đúng nội dung', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/uploads')
      .set(auth())
      .attach('file', Buffer.from('%PDF-1.4 nội dung'), {
        filename: 'Báo cáo quý 4.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const body = response.body as {
      url: string;
      name: string;
      size: number;
      isImage: boolean;
    };
    expect(body.url).toMatch(/^\/api\/uploads\/[0-9a-f-]{36}\.pdf$/);
    expect(body.name).toBe('Báo cáo quý 4.pdf');
    expect(body.size).toBe(Buffer.byteLength('%PDF-1.4 nội dung'));
    expect(body.isImage).toBe(false);
    expect(readdirSync(uploadDir)).toHaveLength(1);

    // Tải về KHÔNG cần token (để dùng được trong thẻ <img> / liên kết).
    const download = await request(app.getHttpServer())
      .get(`${body.url}?name=${encodeURIComponent('Báo cáo quý 4.pdf')}`)
      .expect(200);

    expect(download.headers['content-disposition']).toBe(
      `attachment; filename*=UTF-8''${encodeURIComponent('Báo cáo quý 4.pdf')}`,
    );
    expect(download.headers['x-content-type-options']).toBe('nosniff');
    expect(download.headers['content-security-policy']).toContain('sandbox');
    expect((download.body as Buffer).toString()).toBe('%PDF-1.4 nội dung');
  });

  it('ảnh hiển thị inline, và đánh dấu isImage', async () => {
    const upload = await request(app.getHttpServer())
      .post('/api/uploads')
      .set(auth())
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'a.PNG')
      .expect(201);

    const body = upload.body as { url: string; isImage: boolean };
    expect(body.isImage).toBe(true);
    expect(body.url.endsWith('.png')).toBe(true);

    const download = await request(app.getHttpServer())
      .get(body.url)
      .expect(200);
    expect(download.headers['content-disposition']).toBe('inline');
    expect(download.headers['content-type']).toContain('image/png');
  });

  it('tên gợi ý chứa ký tự điều khiển / dấu gạch chéo được làm sạch', async () => {
    const upload = await request(app.getHttpServer())
      .post('/api/uploads')
      .set(auth())
      .attach('file', Buffer.from('x'), 'b.txt')
      .expect(201);
    const { url } = upload.body as { url: string };

    const download = await request(app.getHttpServer())
      .get(`${url}?name=${encodeURIComponent('../a\r\nSet-Cookie: x=1.txt')}`)
      .expect(200);

    const disposition = download.headers['content-disposition'];
    expect(disposition).not.toMatch(/[\r\n]/);
    expect(decodeURIComponent(disposition)).not.toContain('../');
    expect(download.headers['set-cookie']).toBeUndefined();
  });

  it.each([
    '/api/uploads/..%2F..%2Fpackage.json',
    '/api/uploads/evil.png',
    '/api/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.html',
    '/api/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.png', // đúng dạng nhưng không tồn tại
  ])('tải %s -> 404', async (path) => {
    await request(app.getHttpServer()).get(path).expect(404);
  });
});
