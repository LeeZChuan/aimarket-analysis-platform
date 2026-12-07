import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ConversationListItem } from '../types/conversation';
import type { PinnedConversation, PinnedConversations } from '../utils/conversationHistory';

interface ConversationHistoryPreferences {
  pinnedByOwner: Record<string, PinnedConversations>;
  pinConversation: (owner: string, conversation: ConversationListItem) => void;
  unpinConversation: (owner: string, conversationId: string) => void;
  syncPinnedConversations: (owner: string, conversations: ConversationListItem[]) => void;
}

function storeConversation(conversation: ConversationListItem): PinnedConversation['conversation'] {
  return { ...conversation, lastActivity: conversation.lastActivity.toISOString() };
}

export const useConversationHistoryPreferences = create<ConversationHistoryPreferences>()(
  persist(
    (set) => ({
      pinnedByOwner: {},
      pinConversation: (owner, conversation) => set((state) => ({
        pinnedByOwner: {
          ...state.pinnedByOwner,
          [owner]: {
            ...state.pinnedByOwner[owner],
            [conversation.id]: { conversation: storeConversation(conversation), pinnedAt: Date.now() },
          },
        },
      })),
      unpinConversation: (owner, conversationId) => set((state) => {
        const current = state.pinnedByOwner[owner];
        if (!current?.[conversationId]) return state;
        const next = { ...current };
        delete next[conversationId];
        return { pinnedByOwner: { ...state.pinnedByOwner, [owner]: next } };
      }),
      syncPinnedConversations: (owner, conversations) => set((state) => {
        const current = state.pinnedByOwner[owner];
        if (!current) return state;
        const next = { ...current };
        let changed = false;
        for (const conversation of conversations) {
          const saved = current[conversation.id];
          if (!saved) continue;
          const latest = storeConversation(conversation);
          if (JSON.stringify(saved.conversation) !== JSON.stringify(latest)) {
            next[conversation.id] = { ...saved, conversation: latest };
            changed = true;
          }
        }
        return changed ? { pinnedByOwner: { ...state.pinnedByOwner, [owner]: next } } : state;
      }),
    }),
    {
      name: 'conversation-history-preferences',
      partialize: (state) => ({ pinnedByOwner: state.pinnedByOwner }),
    },
  ),
);
