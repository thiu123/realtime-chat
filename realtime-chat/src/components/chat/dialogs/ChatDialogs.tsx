import { AddMembersDialog } from "./AddMembersDialog";
import { BlockedUsersDialog } from "./BlockedUsersDialog";
import { BrowseChannelsDialog } from "./BrowseChannelsDialog";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { CreateChannelDialog } from "./CreateChannelDialog";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { PinnedMessagesDialog } from "./PinnedMessagesDialog";
import { ProfileDialog } from "./ProfileDialog";
import { ReportDialog } from "./ReportDialog";
import { SavedItemsDialog } from "./SavedItemsDialog";
import { ThreadsDialog } from "./ThreadsDialog";

export function ChatDialogs() {
  return (
    <>
      <PinnedMessagesDialog />
      <SavedItemsDialog />
      <ThreadsDialog />
      <BlockedUsersDialog />
      <ChangePasswordDialog />
      <ProfileDialog />
      <DeleteAccountDialog />
      <ReportDialog />
      <CreateChannelDialog />
      <BrowseChannelsDialog />
      <AddMembersDialog />
    </>
  );
}
