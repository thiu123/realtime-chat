/**
 * Khung xương của cả màn hình chat trong lúc tải danh sách cuộc trò chuyện lần đầu:
 * thanh trên, sidebar và khung tin nhắn đúng vị trí thật, để lúc dữ liệu về không bị giật bố cục.
 */
export function ChatLoadingScreen() {
  return (
    <div
      role="status"
      aria-label="Loading your conversations"
      className="flex h-dvh flex-col overflow-hidden bg-board"
    >
      <div className="h-12 shrink-0 bg-board-deep" />

      <div className="flex min-h-0 flex-1">
        <div className="hidden w-72 shrink-0 space-y-2 px-3 py-4 lg:block">
          {[56, 40, 64, 48, 52, 44].map((width, index) => (
            <div key={index} className="flex animate-pulse items-center gap-2 px-2 py-1.5">
              <div className="size-5 rounded-[5px] bg-board-2" />
              <div className="h-3.5 rounded bg-board-2" style={{ width: `${width}%` }} />
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col bg-paper lg:rounded-tl-xl">
          <div className="flex h-14 shrink-0 items-center gap-3 border-b border-rule px-5">
            <div className="size-9 animate-pulse rounded-card bg-paper-3" />
            <div className="h-4 w-32 animate-pulse rounded bg-paper-3" />
          </div>

          <div className="space-y-5 px-5 py-6">
            {[72, 48, 88].map((width, index) => (
              <div key={index} className="flex animate-pulse gap-3">
                <div className="size-9 shrink-0 rounded-card bg-paper-3" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <div className="h-3.5 w-28 rounded bg-paper-3" />
                  <div className="h-3.5 rounded bg-paper-2" style={{ width: `${width}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
