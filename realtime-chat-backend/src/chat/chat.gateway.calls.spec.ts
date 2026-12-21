import { ConversationType } from '../conversations/entities/conversation.entity';
import { CallsService } from './calls.service';
import { ChatGateway } from './chat.gateway';
import type { ChatSocket } from './chat.types';
import { PresenceService } from './presence.service';

// @nestjs/typeorm chỉ có bản ESM nên jest không đọc được; thay decorator InjectRepository bằng hàm rỗng.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const ALICE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONVERSATION_ID = '11111111-1111-4111-8111-111111111111';

interface Emitted {
  target: unknown;
  event: string;
  payload: unknown;
}

describe('ChatGateway: cuộc gọi', () => {
  let gateway: ChatGateway;
  let callsService: CallsService;
  let presenceService: PresenceService;
  let emitted: Emitted[];

  const conversationsService = { findByIdForUser: jest.fn() };
  const moderationService = { isBlockedBetween: jest.fn() };

  const recorder = (target: unknown) => ({
    emit: (event: string, payload: unknown) => {
      emitted.push({ target, event, payload });
    },
  });

  const fakeClient = (id: string, userId: string) =>
    ({
      id,
      data: { userId },
      to: (room: string) => recorder(room),
    }) as unknown as ChatSocket;

  const alice = () => fakeClient('alice-tab', ALICE);
  const bob = () => fakeClient('bob-tab', BOB);

  const directConversation = (type = ConversationType.DIRECT) => ({
    id: CONVERSATION_ID,
    type,
    participants: [
      { id: ALICE, name: 'Alice', avatar: 'a.png' },
      { id: BOB, name: 'Bob', avatar: '' },
    ],
  });

  const eventsNamed = (event: string) =>
    emitted.filter((item) => item.event === event);

  const invite = (client = alice(), video = true) =>
    gateway.handleCallInvite(client, {
      conversationId: CONVERSATION_ID,
      video,
    });

  const startRinging = async () => {
    const result = await invite();
    emitted.length = 0;

    return (result as { callId: string }).callId;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    emitted = [];

    callsService = new CallsService();
    presenceService = new PresenceService();
    presenceService.addSocket(ALICE, 'alice-tab');
    presenceService.addSocket(BOB, 'bob-tab');

    conversationsService.findByIdForUser.mockResolvedValue(
      directConversation(),
    );
    moderationService.isBlockedBetween.mockResolvedValue(false);

    gateway = new ChatGateway(
      {} as never,
      conversationsService as never,
      {} as never,
      presenceService,
      {} as never,
      moderationService as never,
      {} as never,
      callsService,
    );
    gateway.server = {
      to: (target: unknown) => recorder(target),
      emit: (event: string, payload: unknown) => {
        emitted.push({ target: 'all', event, payload });
      },
    } as never;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('callInvite', () => {
    it('đổ chuông tới room của người nhận, kèm thông tin người gọi', async () => {
      const result = await invite();

      expect(result).toMatchObject({ status: 'ringing' });
      expect(eventsNamed('incomingCall')).toEqual([
        {
          target: `user:${BOB}`,
          event: 'incomingCall',
          payload: {
            callId: (result as { callId: string }).callId,
            conversationId: CONVERSATION_ID,
            video: true,
            caller: { id: ALICE, name: 'Alice', avatar: 'a.png' },
          },
        },
      ]);
    });

    it('chỉ coi là gọi video khi video === true', async () => {
      await gateway.handleCallInvite(alice(), {
        conversationId: CONVERSATION_ID,
      });

      expect(eventsNamed('incomingCall')[0].payload).toMatchObject({
        video: false,
      });
    });

    it('socket chưa xác thực thì bị từ chối', async () => {
      const result = await invite(fakeClient('x', ''));

      expect(result).toEqual({ status: 'error', message: 'Chưa xác thực' });
    });

    it('không phải thành viên đoạn chat thì từ chối, không đổ chuông', async () => {
      conversationsService.findByIdForUser.mockResolvedValue(null);

      const result = await invite();

      expect(result).toMatchObject({ status: 'error' });
      expect(emitted).toHaveLength(0);
    });

    it('channel thì từ chối: chỉ gọi được chat 1-1', async () => {
      conversationsService.findByIdForUser.mockResolvedValue(
        directConversation(ConversationType.CHANNEL),
      );

      const result = await invite();

      expect(result).toEqual({
        status: 'error',
        message: 'Chỉ gọi được trong chat 1-1',
      });
    });

    it('hai người đã chặn nhau thì từ chối', async () => {
      moderationService.isBlockedBetween.mockResolvedValue(true);

      const result = await invite();

      expect(result).toMatchObject({ status: 'error' });
      expect(eventsNamed('incomingCall')).toHaveLength(0);
    });

    it('người nhận offline thì từ chối', async () => {
      presenceService.removeSocket('bob-tab');

      const result = await invite();

      expect(result).toEqual({
        status: 'error',
        message: 'Người này đang offline',
      });
    });

    it('người nhận đang bận thì từ chối, không đổ chuông lần hai', async () => {
      await startRinging();

      const result = await gateway.handleCallInvite(
        fakeClient('carol-tab', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
        { conversationId: CONVERSATION_ID },
      );

      expect(result).toMatchObject({ status: 'error' });
      expect(eventsNamed('incomingCall')).toHaveLength(0);
    });
  });

  describe('callAccept', () => {
    it('báo tab người gọi và tắt chuông ở các tab khác của người nhận', async () => {
      const callId = await startRinging();

      const result = gateway.handleCallAccept(bob(), { callId });

      expect(result).toEqual({ status: 'ok' });
      expect(emitted).toEqual([
        { target: 'alice-tab', event: 'callAccepted', payload: { callId } },
        {
          target: `user:${BOB}`,
          event: 'callAnsweredElsewhere',
          payload: { callId },
        },
      ]);
    });

    it('người gọi không tự nghe máy được', async () => {
      const callId = await startRinging();

      const result = gateway.handleCallAccept(alice(), { callId });

      expect(result).toMatchObject({ status: 'error' });
      expect(eventsNamed('callAccepted')).toHaveLength(0);
    });
  });

  describe('callEnd', () => {
    it('người nhận từ chối: báo rejected tới room của cả hai', async () => {
      const callId = await startRinging();

      gateway.handleCallEnd(bob(), { callId });

      expect(emitted).toEqual([
        {
          target: [`user:${ALICE}`, `user:${BOB}`],
          event: 'callEnded',
          payload: { callId, reason: 'rejected' },
        },
      ]);
    });

    it('người gọi huỷ khi còn đổ chuông là cancelled', async () => {
      const callId = await startRinging();

      gateway.handleCallEnd(alice(), { callId });

      expect(eventsNamed('callEnded')[0].payload).toEqual({
        callId,
        reason: 'cancelled',
      });
    });

    it('cúp máy khi đang nói chuyện là hangup', async () => {
      const callId = await startRinging();
      gateway.handleCallAccept(bob(), { callId });
      emitted.length = 0;

      gateway.handleCallEnd(alice(), { callId });

      expect(eventsNamed('callEnded')[0].payload).toEqual({
        callId,
        reason: 'hangup',
      });
    });

    it('hết 30 giây không ai nghe thì báo missed', async () => {
      const callId = await startRinging();

      jest.advanceTimersByTime(30_000);

      expect(eventsNamed('callEnded')[0].payload).toEqual({
        callId,
        reason: 'missed',
      });
    });
  });

  describe('callSignal', () => {
    it('chuyển tiếp qua lại đúng tab của hai bên', async () => {
      const callId = await startRinging();
      gateway.handleCallAccept(bob(), { callId });
      emitted.length = 0;

      const offer = { type: 'offer', sdp: 'v=0' };
      const candidate = { candidate: { candidate: 'candidate:1' } };
      gateway.handleCallSignal(alice(), { callId, data: offer });
      gateway.handleCallSignal(bob(), { callId, data: candidate });

      expect(emitted).toEqual([
        {
          target: 'bob-tab',
          event: 'callSignal',
          payload: { callId, data: offer },
        },
        {
          target: 'alice-tab',
          event: 'callSignal',
          payload: { callId, data: candidate },
        },
      ]);
    });

    it('chưa nghe máy thì không chuyển tiếp', async () => {
      const callId = await startRinging();

      const result = gateway.handleCallSignal(alice(), {
        callId,
        data: { type: 'offer', sdp: 'v=0' },
      });

      expect(result).toMatchObject({ status: 'error' });
      expect(emitted).toHaveLength(0);
    });

    it('dữ liệu không phải object thì từ chối', async () => {
      const callId = await startRinging();
      gateway.handleCallAccept(bob(), { callId });
      emitted.length = 0;

      for (const data of [null, 'x', 5, undefined]) {
        expect(gateway.handleCallSignal(alice(), { callId, data })).toEqual({
          status: 'error',
          message: 'Dữ liệu cuộc gọi không hợp lệ',
        });
      }
      expect(emitted).toHaveLength(0);
    });

    it('tab khác của người nhận không chen tín hiệu vào được', async () => {
      const callId = await startRinging();
      gateway.handleCallAccept(bob(), { callId });
      emitted.length = 0;

      const result = gateway.handleCallSignal(fakeClient('bob-tab-2', BOB), {
        callId,
        data: { type: 'answer', sdp: 'v=0' },
      });

      expect(result).toMatchObject({ status: 'error' });
      expect(emitted).toHaveLength(0);
    });
  });

  describe('mất kết nối', () => {
    it('người gọi đóng tab thì báo disconnected tới cả hai', async () => {
      const callId = await startRinging();

      gateway.handleDisconnect(alice());

      expect(eventsNamed('callEnded')).toEqual([
        {
          target: [`user:${ALICE}`, `user:${BOB}`],
          event: 'callEnded',
          payload: { callId, reason: 'disconnected' },
        },
      ]);
    });

    it('đóng tab không dính tới cuộc gọi thì cuộc gọi vẫn còn', async () => {
      presenceService.addSocket(ALICE, 'alice-tab-2');
      await startRinging();

      gateway.handleDisconnect(fakeClient('alice-tab-2', ALICE));

      expect(eventsNamed('callEnded')).toHaveLength(0);
      expect(callsService.findByUser(ALICE)).toBeDefined();
    });
  });
});
