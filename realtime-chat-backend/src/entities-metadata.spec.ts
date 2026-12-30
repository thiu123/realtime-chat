import { DataSource } from 'typeorm';

import { RefreshToken } from './auth/entities/refresh-token.entity';
import { MessageBookmark } from './bookmarks/entities/message-bookmark.entity';
import { ChannelAdmin } from './conversations/entities/channel-admin.entity';
import { Conversation } from './conversations/entities/conversation.entity';
import { MessageMention } from './messages/entities/message-mention.entity';
import { MessageReaction } from './messages/entities/message-reaction.entity';
import { MessageRead } from './messages/entities/message-read.entity';
import { Message } from './messages/entities/message.entity';
import { UserBlock } from './moderation/entities/user-block.entity';
import { UserReport } from './moderation/entities/user-report.entity';
import { User } from './users/entities/user.entity';

describe('Entity metadata', () => {
  const dataSource = new DataSource({
    type: 'mysql',
    database: 'metadata_only',
    entities: [
      User,
      Conversation,
      ChannelAdmin,
      Message,
      MessageRead,
      MessageReaction,
      MessageMention,
      MessageBookmark,
      RefreshToken,
      UserBlock,
      UserReport,
    ],
  });

  beforeAll(async () => {
    // buildMetadatas là hàm nội bộ của TypeORM; gọi trực tiếp để khỏi phải mở kết nối.
    await (
      dataSource as unknown as { buildMetadatas(): Promise<void> }
    ).buildMetadatas();
  });

  it('các bảng mới có đúng tên và khoá chính', () => {
    const pk = (entity: new (...args: never[]) => unknown) =>
      dataSource
        .getMetadata(entity)
        .primaryColumns.map((column) => column.databaseName);

    expect(pk(MessageMention)).toEqual(['message_id', 'user_id']);
    expect(pk(MessageBookmark)).toEqual(['message_id', 'user_id']);
    expect(pk(UserBlock)).toEqual(['blocker_id', 'blocked_id']);
    expect(pk(ChannelAdmin)).toEqual(['conversation_id', 'user_id']);
    expect(pk(RefreshToken)).toEqual(['id']);
    expect(pk(UserReport)).toEqual(['id']);
  });

  it('tin nhắn có các cột tệp đính kèm, ghim và sửa', () => {
    const columns = dataSource
      .getMetadata(Message)
      .columns.map((column) => column.databaseName);

    expect(columns).toEqual(
      expect.arrayContaining([
        'file_url',
        'file_name',
        'file_size',
        'pinned_at',
        'pinned_by_id',
        'edited_at',
        'thread_id',
      ]),
    );
  });
});
