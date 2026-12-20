import { AddMembersDialog } from "./AddMembersDialog";
import { BlockedUsersDialog } from "./BlockedUsersDialog";
import { BrowseChannelsDialog } from "./BrowseChannelsDialog";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { CreateChannelDialog } from "./CreateChannelDialog";
import { PinnedMessagesDialog } from "./PinnedMessagesDialog";
import { ReportDialog } from "./ReportDialog";
import { SavedItemsDialog } from "./SavedItemsDialog";

export function ChatDialogs() {
  return (
    <>
      <PinnedMessagesDialog />
      <SavedItemsDialog />
      <BlockedUsersDialog />
      <ChangePasswordDialog />
      <ReportDialog />
      <CreateChannelDialog />
      <BrowseChannelsDialog />
      <AddMembersDialog />
    </>
  );
}
