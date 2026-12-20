"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/ui.store";

export function DetailsPanelHeader({ title }: { title: string }) {
  const setDetailsOpen = useUiStore((state) => state.setDetailsOpen);

  return (
    <div className="flex h-14 shrink-0 items-center justify-between border-b border-rule pr-3 pl-5">
      <h2 className="text-lg">{title}</h2>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setDetailsOpen(false)}
        aria-label="Close details"
        title="Close details"
        className="[@media(pointer:coarse)]:size-11"
      >
        <X />
      </Button>
    </div>
  );
}
