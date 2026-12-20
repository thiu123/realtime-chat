import { BlockedUsersDialog } from "./BlockedUsersDialog";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { PinnedMessagesDialog } from "./PinnedMessagesDialog";
import { ReportDialog } from "./ReportDialog";
import { SavedItemsDialog } from "./SavedItemsDialog";

/**
 * Các hộp thoại dùng chung của màn hình chat, gắn MỘT lần ở app/page.tsx. Mỗi hộp thoại tự đọc cờ
 * mở/đóng ở ui.store nên nơi nào cần mở thì gọi thẳng store, không phải chuyền gì qua props.
 */
export function ChatDialogs() {
  return (
    <>
      <PinnedMessagesDialog />
      <SavedItemsDialog />
      <BlockedUsersDialog />
      <ChangePasswordDialog />
      <ReportDialog />
    </>
  );
}
