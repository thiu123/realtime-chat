import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { CALL_RING_TIMEOUT_MS, CallsService } from './calls.service';

const ALICE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CAROL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CONVERSATION_ID = '11111111-1111-4111-8111-111111111111';

describe('CallsService', () => {
  let service: CallsService;
  const onTimeout = jest.fn();

  const startCall = (callerId = ALICE, calleeId = BOB) =>
    service.start(
      {
        conversationId: CONVERSATION_ID,
        callerId,
        calleeId,
        video: true,
        callerSocketId: 'alice-tab-1',
      },
      onTimeout,
    );

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    service = new CallsService();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('start', () => {
    it('tạo cuộc gọi đang đổ chuông, chưa biết tab của người nhận', () => {
      const call = startCall();

      expect(call).toMatchObject({
        callerId: ALICE,
        calleeId: BOB,
        video: true,
        status: 'ringing',
        callerSocketId: 'alice-tab-1',
        calleeSocketId: null,
      });
      expect(service.findByUser(BOB)?.id).toBe(call.id);
    });

    it('người gọi đang trong cuộc gọi khác thì từ chối', () => {
      startCall();

      expect(() => startCall(ALICE, CAROL)).toThrow(BadRequestException);
    });

    it('người nhận đang bận thì từ chối', () => {
      startCall();

      expect(() => startCall(CAROL, BOB)).toThrow(
        new BadRequestException('Người này đang bận'),
      );
    });

    it('đổ chuông quá hạn thì gỡ cuộc gọi và báo missed', () => {
      const call = startCall();

      jest.advanceTimersByTime(CALL_RING_TIMEOUT_MS);

      expect(onTimeout).toHaveBeenCalledWith(call);
      expect(service.findByUser(ALICE)).toBeUndefined();
    });
  });

  describe('accept', () => {
    it('người nhận nghe máy: chuyển sang active, nhớ tab và dừng hẹn giờ', () => {
      const call = startCall();

      service.accept(call.id, BOB, 'bob-tab-2');
      jest.advanceTimersByTime(CALL_RING_TIMEOUT_MS * 2);

      expect(call.status).toBe('active');
      expect(call.calleeSocketId).toBe('bob-tab-2');
      expect(onTimeout).not.toHaveBeenCalled();
    });

    it('người gọi không tự nghe máy của mình được', () => {
      const call = startCall();

      expect(() => service.accept(call.id, ALICE, 'alice-tab-1')).toThrow(
        ForbiddenException,
      );
    });

    it('người ngoài cuộc gọi bị từ chối', () => {
      const call = startCall();

      expect(() => service.accept(call.id, CAROL, 'carol-tab')).toThrow(
        ForbiddenException,
      );
    });

    it('nghe máy hai lần thì lần hai bị từ chối', () => {
      const call = startCall();
      service.accept(call.id, BOB, 'bob-tab-1');

      expect(() => service.accept(call.id, BOB, 'bob-tab-2')).toThrow(
        BadRequestException,
      );
    });

    it('callId không phải UUID hoặc không tồn tại thì báo không còn tồn tại', () => {
      expect(() => service.accept('abc', BOB, 'tab')).toThrow(
        NotFoundException,
      );
      expect(() =>
        service.accept('99999999-9999-4999-8999-999999999999', BOB, 'tab'),
      ).toThrow(NotFoundException);
    });
  });

  describe('end: lý do kết thúc tự suy ra', () => {
    it('người gọi kết thúc khi còn đổ chuông là cancelled', () => {
      const call = startCall();

      expect(service.end(call.id, ALICE).reason).toBe('cancelled');
      expect(service.findByUser(ALICE)).toBeUndefined();
    });

    it('người nhận kết thúc khi còn đổ chuông là rejected', () => {
      const call = startCall();

      expect(service.end(call.id, BOB).reason).toBe('rejected');
    });

    it('đang nói chuyện thì bên nào cúp cũng là hangup', () => {
      const call = startCall();
      service.accept(call.id, BOB, 'bob-tab-1');

      expect(service.end(call.id, ALICE).reason).toBe('hangup');
    });

    it('kết thúc xong thì dừng hẹn giờ, không báo missed muộn', () => {
      const call = startCall();
      service.end(call.id, ALICE);

      jest.advanceTimersByTime(CALL_RING_TIMEOUT_MS * 2);

      expect(onTimeout).not.toHaveBeenCalled();
    });

    it('người ngoài không kết thúc được cuộc gọi của người khác', () => {
      const call = startCall();

      expect(() => service.end(call.id, CAROL)).toThrow(ForbiddenException);
      expect(service.findByUser(ALICE)).toBeDefined();
    });
  });

  describe('getRelayTarget', () => {
    it('chuyển tiếp qua lại đúng tab của hai bên', () => {
      const call = startCall();
      service.accept(call.id, BOB, 'bob-tab-1');

      expect(service.getRelayTarget(call.id, ALICE, 'alice-tab-1')).toBe(
        'bob-tab-1',
      );
      expect(service.getRelayTarget(call.id, BOB, 'bob-tab-1')).toBe(
        'alice-tab-1',
      );
    });

    it('chưa nghe máy thì chưa cho gửi tín hiệu', () => {
      const call = startCall();

      expect(() =>
        service.getRelayTarget(call.id, ALICE, 'alice-tab-1'),
      ).toThrow(BadRequestException);
    });

    it('tab khác của cùng người dùng không chen vào được', () => {
      const call = startCall();
      service.accept(call.id, BOB, 'bob-tab-1');

      expect(() => service.getRelayTarget(call.id, BOB, 'bob-tab-2')).toThrow(
        ForbiddenException,
      );
    });
  });

  describe('endBySocket', () => {
    it('đóng tab của người gọi thì kết thúc cuộc gọi', () => {
      const call = startCall();

      expect(service.endBySocket('alice-tab-1', ALICE, true)).toEqual([call]);
      expect(service.findByUser(BOB)).toBeUndefined();
    });

    it('đóng tab khác của người gọi thì cuộc gọi vẫn còn', () => {
      startCall();

      expect(service.endBySocket('alice-tab-2', ALICE, true)).toEqual([]);
      expect(service.findByUser(ALICE)).toBeDefined();
    });

    it('người nhận đang đổ chuông mà offline hẳn thì kết thúc', () => {
      const call = startCall();

      expect(service.endBySocket('bob-tab-1', BOB, false)).toEqual([call]);
    });

    it('người nhận đóng một tab nhưng còn tab khác thì tiếp tục đổ chuông', () => {
      startCall();

      expect(service.endBySocket('bob-tab-1', BOB, true)).toEqual([]);
    });

    it('đang nói chuyện: đóng đúng tab nghe máy thì kết thúc', () => {
      const call = startCall();
      service.accept(call.id, BOB, 'bob-tab-2');

      expect(service.endBySocket('bob-tab-2', BOB, true)).toEqual([call]);
    });
  });
});
