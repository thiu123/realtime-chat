"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import { useDraftStore } from "@/stores/draft.store";
import { useModerationStore } from "@/stores/moderation.store";
import { useSavedStore } from "@/stores/saved.store";
import { useUiStore } from "@/stores/ui.store";

// Xoá mọi dữ liệu của phiên để người đăng nhập sau không thấy chat của người trước.
export function useEndSession() {
  const router = useRouter();

  return useCallback(() => {
    useAuthStore.getState().clearAuth();
    useChatStore.getState().reset();
    useDraftStore.getState().reset();
    useSavedStore.getState().reset();
    useModerationStore.getState().reset();
    useUiStore.getState().reset();
    router.replace("/login");
  }, [router]);
}
