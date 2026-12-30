"use client";

import { useCallback, useEffect } from "react";

import { toUIMessage } from "@/lib/chat-mappers";
import { getThread } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

// Panel thread và panel chi tiết dùng chung một chỗ nên mở cái này thì đóng cái kia.
export function openThread(rootId: string, targetId?: string) {
  useUiStore.getState().setDetailsOpen(false);
  useChatStore.getState().openThread(rootId, targetId);
}

// Chỉ gắn ở ThreadPanel.
export function useThread() {
  const rootId = useChatStore((state) => state.threadRootId);
  const loading = useChatStore((state) => state.threadLoading);
  const error = useChatStore((state) => state.threadError);
  const targetId = useChatStore((state) => state.threadTargetId);

  const load = useCallback(async () => {
    if (!rootId) return;

    const store = useChatStore.getState();
    store.setThreadStatus({ loading: true, error: false });

    try {
      const messages = await getThread(rootId);
      store.setThreadMessages(rootId, messages.map(toUIMessage));
    } catch (caught) {
      console.error("Không tải được thread:", caught);
      if (useChatStore.getState().threadRootId === rootId) {
        store.setThreadStatus({ loading: false, error: true });
      }
    }
  }, [rootId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!targetId || loading || error) return;

    const store = useChatStore.getState();
    store.clearThreadTarget();

    if (store.threadMessages.some((message) => message.id === targetId)) {
      store.setHighlightedMessageId(targetId);
    } else {
      useUiStore
        .getState()
        .showNotice("Couldn’t find that message. It may have been deleted.");
    }
  }, [targetId, loading, error]);

  return { retry: load };
}
