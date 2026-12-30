"use client";

import { shrinkAvatar } from "@/lib/files";
import { updateUserProfile, uploadFile } from "@/services/chat.service";
import { useAuthStore } from "@/stores/auth.store";

async function saveProfile(changes: { name?: string; avatar?: string }) {
  const { user, updateProfile } = useAuthStore.getState();
  if (!user) return;

  const updated = await updateUserProfile(user.id, changes);
  updateProfile(updated.name, updated.avatar ?? "");
}

export const renameMe = (name: string) => saveProfile({ name });

export const removeMyAvatar = () => saveProfile({ avatar: "" });

export async function changeMyAvatar(file: File) {
  const { url } = await uploadFile(await shrinkAvatar(file));
  await saveProfile({ avatar: url });
}
