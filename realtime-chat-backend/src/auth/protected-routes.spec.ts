import {
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { BookmarksController } from '../bookmarks/bookmarks.controller';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { ConversationsController } from '../conversations/conversations.controller';
import { ConversationsService } from '../conversations/conversations.service';
import { MessagesController } from '../messages/messages.controller';
import { MessagesService } from '../messages/messages.service';
import { ModerationController } from '../moderation/moderation.controller';
import { ModerationService } from '../moderation/moderation.service';
import { UploadsController } from '../uploads/uploads.controller';
import { UsersController } from '../users/users.controller';
import { UsersService } from '../users/users.service';
import { JWT_FALLBACK_SECRET } from './auth.constants';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';

// @nestjs/typeorm chỉ có bản ESM, jest không đọc được; các service ở đây đều là bản giả.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const ALICE = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'a@test' };
const BOB_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONVERSATION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('Route REST cần đăng nhập', () => {
  let app: INestApplication<App>;
  let token: string;

  const usersService = {
    findAll: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    update: jest.fn().mockResolvedValue({}),
    // Giữ logic thật của assertIsSelf vì đó chính là thứ cần kiểm tra.
    assertIsSelf: (target: string, current: string) =>
      new UsersService({} as never, {} as never).assertIsSelf(target, current),
  };
  const conversationsService = {
    findAllByUserId: jest.fn().mockResolvedValue([]),
    findIdsByUserId: jest.fn().mockResolvedValue([]),
    createOrGet: jest.fn().mockResolvedValue({}),
    findOneForUser: jest.fn(),
    remove: jest.fn(),
  };
  const messagesService = {
    findByConversation: jest
      .fn()
      .mockResolvedValue({ messages: [], hasMore: false }),
    findOne: jest.fn(),
    findPinned: jest.fn().mockResolvedValue([]),
    search: jest.fn().mockResolvedValue({ messages: [], hasMore: false }),
    findJoinedThreads: jest
      .fn()
      .mockResolvedValue({ threads: [], hasMore: false }),
  };
  const bookmarksService = {
    list: jest.fn().mockResolvedValue({ bookmarks: [] }),
    add: jest.fn().mockResolvedValue({}),
    remove: jest.fn().mockResolvedValue({}),
  };
  const moderationService = {
    listBlockedUsers: jest.fn().mockResolvedValue([]),
    block: jest.fn().mockResolvedValue({}),
    unblock: jest.fn().mockResolvedValue({}),
    report: jest.fn().mockResolvedValue({}),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: JWT_FALLBACK_SECRET }),
      ],
      controllers: [
        UsersController,
        ConversationsController,
        MessagesController,
        BookmarksController,
        ModerationController,
        UploadsController,
      ],
      providers: [
        JwtStrategy,
        // Không có .env trong test -> JwtStrategy dùng khoá dự phòng.
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: AuthService, useValue: { validateUser: () => ALICE } },
        { provide: UsersService, useValue: usersService },
        { provide: ConversationsService, useValue: conversationsService },
        { provide: MessagesService, useValue: messagesService },
        { provide: BookmarksService, useValue: bookmarksService },
        { provide: ModerationService, useValue: moderationService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    token = moduleRef
      .get(JwtService)
      .sign({ sub: ALICE.id, email: ALICE.email });
  });

  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());

  const auth = () => ({ Authorization: `Bearer ${token}` });

  it.each([
    ['get', '/users'],
    ['get', `/users/${BOB_ID}`],
    ['patch', `/users/${ALICE.id}`],
    ['get', '/conversations'],
    ['post', '/conversations'],
    ['get', `/conversations/${CONVERSATION_ID}`],
    ['delete', `/conversations/${CONVERSATION_ID}`],
    ['get', '/conversations/channels'],
    ['post', '/conversations/channels'],
    ['patch', `/conversations/${CONVERSATION_ID}`],
    ['post', `/conversations/${CONVERSATION_ID}/join`],
    ['post', `/conversations/${CONVERSATION_ID}/leave`],
    ['post', `/conversations/${CONVERSATION_ID}/members`],
    ['get', `/messages/conversation/${CONVERSATION_ID}`],
    ['get', `/messages/${CONVERSATION_ID}`],
    ['get', '/messages/search?q=abc'],
    ['get', '/messages/threads'],
    ['get', `/messages/conversation/${CONVERSATION_ID}/pinned`],
    ['get', '/bookmarks'],
    ['put', `/bookmarks/${CONVERSATION_ID}`],
    ['delete', `/bookmarks/${CONVERSATION_ID}`],
    ['get', '/moderation/blocks'],
    ['put', `/moderation/blocks/${BOB_ID}`],
    ['delete', `/moderation/blocks/${BOB_ID}`],
    ['post', '/moderation/reports'],
    ['post', '/uploads'],
  ] as const)('%s %s không có token -> 401', async (method, path) => {
    await request(app.getHttpServer())[method](path).expect(401);
  });

  it('GET /conversations bỏ qua ?userId= và dùng id trong token', async () => {
    await request(app.getHttpServer())
      .get(`/conversations?userId=${BOB_ID}`)
      .set(auth())
      .expect(200);

    expect(conversationsService.findAllByUserId).toHaveBeenCalledWith(ALICE.id);
  });

  it('POST /conversations: người tạo luôn là người trong token', async () => {
    await request(app.getHttpServer())
      .post('/conversations')
      .set(auth())
      .send({ userId: BOB_ID, participantId: BOB_ID })
      .expect(201);

    expect(conversationsService.createOrGet).toHaveBeenCalledWith(
      ALICE.id,
      BOB_ID,
    );
  });

  it('không phải thành viên thì không đọc được tin nhắn (404)', async () => {
    conversationsService.findOneForUser.mockRejectedValue(
      new NotFoundException(),
    );

    await request(app.getHttpServer())
      .get(`/messages/conversation/${CONVERSATION_ID}`)
      .set(auth())
      .expect(404);

    expect(conversationsService.findOneForUser).toHaveBeenCalledWith(
      CONVERSATION_ID,
      ALICE.id,
    );
    expect(messagesService.findByConversation).not.toHaveBeenCalled();
  });

  it('không sửa được avatar của người khác (403)', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${BOB_ID}/avatar`)
      .set(auth())
      .send({ avatar: 'x' })
      .expect(403);

    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('không còn route xoá thẳng user (phải qua DELETE /auth/account)', async () => {
    await request(app.getHttpServer())
      .delete(`/users/${ALICE.id}`)
      .set(auth())
      .expect(404);
  });

  it('sửa được chính mình', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${ALICE.id}`)
      .set(auth())
      .send({ name: 'Alice' })
      .expect(200);

    expect(usersService.update).toHaveBeenCalledWith(ALICE.id, {
      name: 'Alice',
    });
  });

  describe('tìm kiếm tin nhắn', () => {
    it('chỉ tìm trong các cuộc trò chuyện của người trong token', async () => {
      conversationsService.findIdsByUserId.mockResolvedValue([CONVERSATION_ID]);

      await request(app.getHttpServer())
        .get(
          `/messages/search?q=%20hợp%20đồng%20&limit=5&before=${CONVERSATION_ID}`,
        )
        .set(auth())
        .expect(200);

      expect(conversationsService.findIdsByUserId).toHaveBeenCalledWith(
        ALICE.id,
      );
      expect(messagesService.search).toHaveBeenCalledWith(
        [CONVERSATION_ID],
        'hợp đồng',
        5,
        CONVERSATION_ID,
      );
    });

    it('chỉ định cuộc trò chuyện không phải của mình thì phạm vi tìm rỗng', async () => {
      conversationsService.findIdsByUserId.mockResolvedValue([CONVERSATION_ID]);

      await request(app.getHttpServer())
        .get(`/messages/search?q=abc&conversationId=${BOB_ID}`)
        .set(auth())
        .expect(200);

      expect(messagesService.search).toHaveBeenCalledWith(
        [],
        'abc',
        20,
        undefined,
      );
    });

    it.each([
      '',
      '?q=',
      '?q=%20%20',
      `?q=${'a'.repeat(101)}`,
      '?q=a&limit=0',
      '?q=a&before=x',
    ])('tham số sai %s -> 400', async (query) => {
      await request(app.getHttpServer())
        .get(`/messages/search${query}`)
        .set(auth())
        .expect(400);

      expect(messagesService.search).not.toHaveBeenCalled();
    });
  });

  it('danh sách thread: chỉ trong đoạn chat của người trong token, không bị hiểu là /messages/:id', async () => {
    conversationsService.findIdsByUserId.mockResolvedValue([CONVERSATION_ID]);

    await request(app.getHttpServer())
      .get('/messages/threads?before=2026-01-01T00:00:00.000Z')
      .set(auth())
      .expect(200, { threads: [], hasMore: false });
    await request(app.getHttpServer())
      .get('/messages/threads?before=abc')
      .set(auth())
      .expect(400);

    expect(messagesService.findJoinedThreads).toHaveBeenCalledWith(
      [CONVERSATION_ID],
      ALICE.id,
      new Date('2026-01-01T00:00:00.000Z'),
    );
    expect(messagesService.findOne).not.toHaveBeenCalled();
  });

  it('danh sách ghim: phải là thành viên (404 nếu không)', async () => {
    conversationsService.findOneForUser.mockRejectedValue(
      new NotFoundException(),
    );

    await request(app.getHttpServer())
      .get(`/messages/conversation/${CONVERSATION_ID}/pinned`)
      .set(auth())
      .expect(404);

    expect(messagesService.findPinned).not.toHaveBeenCalled();
  });

  it('bookmark và chặn luôn dùng id trong token', async () => {
    await request(app.getHttpServer())
      .put(`/bookmarks/${CONVERSATION_ID}`)
      .set(auth())
      .expect(200);
    expect(bookmarksService.add).toHaveBeenCalledWith(
      ALICE.id,
      CONVERSATION_ID,
    );

    await request(app.getHttpServer())
      .put(`/moderation/blocks/${BOB_ID}`)
      .set(auth())
      .send({ blockerId: BOB_ID })
      .expect(200);
    expect(moderationService.block).toHaveBeenCalledWith(ALICE.id, BOB_ID);
  });

  it('id không phải UUID ở bookmark / chặn -> 400', async () => {
    await request(app.getHttpServer())
      .put('/bookmarks/abc')
      .set(auth())
      .expect(400);
    await request(app.getHttpServer())
      .put('/moderation/blocks/abc')
      .set(auth())
      .expect(400);
  });

  it('báo cáo: lý do sai -> 400, hợp lệ thì người báo cáo lấy từ token', async () => {
    await request(app.getHttpServer())
      .post('/moderation/reports')
      .set(auth())
      .send({ userId: BOB_ID, reason: 'whatever' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/moderation/reports')
      .set(auth())
      .send({ userId: BOB_ID, reason: 'spam', reporterId: BOB_ID })
      .expect(201);

    expect(moderationService.report).toHaveBeenCalledTimes(1);
    expect(moderationService.report).toHaveBeenCalledWith(
      ALICE.id,
      expect.objectContaining({ userId: BOB_ID, reason: 'spam' }),
    );
  });
});
