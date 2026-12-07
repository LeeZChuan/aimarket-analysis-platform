import type { ConversationListItem } from '../types/conversation';

export interface PinnedConversation {
  conversation: Omit<ConversationListItem, 'lastActivity'> & { lastActivity: string };
  pinnedAt: number;
}

export type PinnedConversations = Record<string, PinnedConversation>;

export function mergeConversationPages(
  current: ConversationListItem[],
  incoming: ConversationListItem[],
): ConversationListItem[] {
  return Array.from(new Map([...current, ...incoming].map((item) => [item.id, item])).values());
}

export function buildConversationHistory(
  conversations: ConversationListItem[],
  pinned: PinnedConversations,
  searchQuery = '',
): ConversationListItem[] {
  // 保存摘要快照，让较早分页中的置顶记录也能在重新打开弹窗时立即显示。
  const savedConversations = Object.values(pinned).map(({ conversation }) => ({
    ...conversation,
    lastActivity: new Date(conversation.lastActivity),
  }));
  const merged = mergeConversationPages(savedConversations, conversations);
  const query = searchQuery.trim().toLowerCase();

  return merged
    .filter((conversation) => !query || [conversation.title, conversation.lastMessage, conversation.stockSymbol]
      .some((value) => value?.toLowerCase().includes(query)))
    .sort((a, b) => {
      const aPin = pinned[a.id];
      const bPin = pinned[b.id];
      if (aPin && bPin) return bPin.pinnedAt - aPin.pinnedAt;
      if (aPin) return -1;
      if (bPin) return 1;
      return b.lastActivity.getTime() - a.lastActivity.getTime();
    });
}
