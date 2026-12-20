"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-error";
import { reportUser } from "@/hooks/useModerationActions";
import { getErrorMessage } from "@/lib/errors";
import { useUiStore } from "@/stores/ui.store";
import type { ReportReason } from "@/types/api";

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Something else" },
];

/** Khớp giới hạn của backend cho ô ghi chú. */
const MAX_DETAILS_LENGTH = 500;

/**
 * Phần form nằm riêng một component: Radix chỉ gắn nội dung hộp thoại khi đang mở, nên mỗi lần mở
 * lại form tự về trạng thái trống, không cần useEffect để reset.
 */
function ReportForm() {
  const target = useUiStore((state) => state.reportTarget);
  const closeReport = useUiStore((state) => state.closeReport);
  const showNotice = useUiStore((state) => state.showNotice);

  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  if (!target) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) return;

    setIsSending(true);
    setError("");

    try {
      await reportUser({
        userId: target.userId,
        reason,
        details: details.trim() || undefined,
        messageId: target.messageId,
      });
      showNotice("Thanks. Your report was sent.");
      closeReport();
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t send the report. Try again."));
      setIsSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-sm font-medium text-ink">Reason</legend>
        {REASONS.map(({ value, label }) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm text-ink transition-colors duration-[var(--dur-micro)] hover:bg-paper-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-focus"
          >
            <input
              type="radio"
              name="report-reason"
              value={value}
              checked={reason === value}
              onChange={() => setReason(value)}
              className="size-4 accent-accent-2"
            />
            {label}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-1.5">
        <label htmlFor="report-details" className="text-sm font-medium text-ink">
          Anything else we should know? (optional)
        </label>
        <textarea
          id="report-details"
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          maxLength={MAX_DETAILS_LENGTH}
          rows={3}
          className="w-full resize-none rounded-input border border-rule-2 bg-cotton px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus"
        />
        <p className="fig text-right text-xs text-muted">
          {details.length}/{MAX_DETAILS_LENGTH}
        </p>
      </div>

      <FormError message={error} />

      <DialogFooter>
        <Button type="button" variant="outline" onClick={closeReport}>
          Cancel
        </Button>
        <Button type="submit" disabled={!reason || isSending}>
          Send report
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * Báo cáo một người (hoặc một tin của họ). Mở bằng `openReport(...)` ở ui.store, từ panel chi tiết
 * hoặc menu "More" của tin nhắn.
 */
export function ReportDialog() {
  const open = useUiStore((state) => state.reportOpen);
  const closeReport = useUiStore((state) => state.closeReport);
  const target = useUiStore((state) => state.reportTarget);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && closeReport()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target?.messageId ? "Report this message" : `Report ${target?.userName ?? "user"}`}
          </DialogTitle>
          <DialogDescription>
            {target?.messageId
              ? `Tell us what’s wrong with this message from ${target.userName}.`
              : "Tell us what’s wrong. Your report is private."}
          </DialogDescription>
        </DialogHeader>

        <ReportForm />
      </DialogContent>
    </Dialog>
  );
}
