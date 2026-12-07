/**
 * 会话历史记录弹窗组件
 *
 * 功能：
 * - 展示所有历史对话记录列表
 * - 搜索功能（按标题或内容搜索）
 * - 显示对话元信息（消息数量、股票代码、最后活动时间）
 * - 人性化时间显示（刚刚/X分钟前/X小时前/X天前）
 * - 点击打开历史对话
 * - 删除对话功能（带二次确认）
 * - 当前浏览器内置顶、取消置顶和分页加载
 * - 加载状态和空状态处理
 *
 * 使用位置：
 * - /components/AIAssistant/ChatPanel/index.tsx - 点击历史按钮后弹出的模态框
 */

import { useState, useEffect, useMemo } from 'react';
import { X, Search, Trash2, Clock, Pin, PinOff } from 'lucide-react';
import { ConversationListItem } from '../../../types/conversation';
import { useConversationStore } from '../../../store/useConversationStore';
import { useConversationHistoryPreferences } from '../../../store/useConversationHistoryPreferences';
import { useStore } from '../../../store/useStore';
import { buildConversationHistory, mergeConversationPages, type PinnedConversations } from '../../../utils/conversationHistory';
import { notifyError, notifySuccess } from '../../../utils/notify';
import { SearchHighlight } from './SearchHighlight';

const EMPTY_PINNED: PinnedConversations = {};

interface ConversationHistoryProps {
  onClose: () => void;
  onSelectConversation: (conversation: ConversationListItem) => void;
}

export function ConversationHistory({ onClose, onSelectConversation }: ConversationHistoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const owner = useStore((state) => state.user?.email?.trim().toLowerCase() || 'local');
  const {
    conversationList,
    loadConversations,
    loadMoreConversations,
    deleteConversation,
    isLoadingConversations,
    isLoadingMoreConversations,
    hasMoreConversations,
    conversationListError,
  } = useConversationStore();
  const { pinnedByOwner, pinConversation, unpinConversation, syncPinnedConversations } =
    useConversationHistoryPreferences();
  const pinned = pinnedByOwner[owner] || EMPTY_PINNED;
  const visibleConversations = useMemo(
    () => buildConversationHistory(conversationList, pinned, searchQuery),
    [conversationList, pinned, searchQuery],
  );

  useEffect(() => {
    loadConversations();
  }, [owner, loadConversations]);

  useEffect(() => {
    syncPinnedConversations(owner, conversationList);
  }, [owner, conversationList, syncPinnedConversations]);

  const handleTogglePin = (conversation: ConversationListItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (pinned[conversation.id]) {
      // 较早分页的置顶快照取消置顶后，仍留在本次已展示的历史记录中。
      useConversationStore.setState((state) => ({
        conversationList: mergeConversationPages(state.conversationList, [conversation]),
      }));
      unpinConversation(owner, conversation.id);
    } else {
      pinConversation(owner, conversation);
    }
  };

  const handleDelete = async (conversationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm('确定要删除这个对话吗？')) {
      if (await deleteConversation(conversationId)) {
        unpinConversation(owner, conversationId);
        notifySuccess('已删除对话');
      } else {
        notifyError('删除对话失败，请重试');
      }
    }
  };

  const formatDate = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return '刚刚';
    if (diffMins < 60) return `${diffMins}分钟前`;
    if (diffHours < 24) return `${diffHours}小时前`;
    if (diffDays < 7) return `${diffDays}天前`;
    return date.toLocaleDateString();
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center z-[20000]" style={{ background: 'rgba(0, 0, 0, 0.5)' }}>
      <div className="rounded-lg shadow-xl w-[600px] max-w-[calc(100vw-2rem)] max-h-[80vh] flex flex-col overflow-hidden" style={{ background: 'var(--bg-secondary)' }}>
        <div className="flex shrink-0 items-center justify-between p-4" style={{ borderBottom: '1px solid var(--border-primary)' }}>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>对话历史</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--bg-tertiary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="shrink-0 p-4" style={{ borderBottom: '1px solid var(--border-primary)' }}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索已加载的对话..."
              className="w-full rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none"
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-primary)',
                color: 'var(--text-primary)',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'var(--accent-primary)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-primary)';
              }}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2">
          {isLoadingConversations ? (
            <div className="flex items-center justify-center h-32">
              <div className="flex gap-1">
                <div className="w-2 h-2 rounded-full animate-bounce" style={{ background: 'var(--accent-primary)' }} />
                <div className="w-2 h-2 rounded-full animate-bounce delay-100" style={{ background: 'var(--accent-primary)' }} />
                <div className="w-2 h-2 rounded-full animate-bounce delay-200" style={{ background: 'var(--accent-primary)' }} />
              </div>
            </div>
          ) : visibleConversations.length === 0 ? (
            <div className="flex items-center justify-center h-32">
              <p className="text-sm" style={{ color: 'var(--text-disabled)' }}>
                {searchQuery.trim()
                  ? hasMoreConversations ? '没有匹配的对话，可继续加载更多记录' : '没有匹配的对话'
                  : '暂无对话记录'}
              </p>
            </div>
          ) : (
            visibleConversations.map((conversation) => (
              <div
                key={conversation.id}
                onClick={() => {
                  onSelectConversation(conversation);
                  onClose();
                }}
                className="rounded-lg p-3 cursor-pointer transition-colors group"
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-primary)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--accent-primary)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-primary)';
                }}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <h3 className="min-w-0 text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      <SearchHighlight text={conversation.title} query={searchQuery} />
                    </h3>
                    {pinned[conversation.id] && (
                      <span className="shrink-0 text-[10px]" style={{ color: 'var(--accent-primary)' }}>已置顶</span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => handleTogglePin(conversation, e)}
                      className="p-1 rounded transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                      style={{ color: pinned[conversation.id] ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                      title={pinned[conversation.id] ? '取消置顶' : '置顶对话（仅当前浏览器）'}
                      aria-label={`${pinned[conversation.id] ? '取消置顶' : '置顶对话'}：${conversation.title}`}
                      aria-pressed={!!pinned[conversation.id]}
                    >
                      {pinned[conversation.id] ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(conversation.id, e)}
                      className="p-1 rounded transition-opacity sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                      title="删除对话"
                      aria-label={`删除对话：${conversation.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </button>
                  </div>
                </div>

                {conversation.lastMessage && (
                  <p className="text-xs leading-5 line-clamp-2 break-words mb-2" style={{ color: 'var(--text-muted)' }}>
                    <SearchHighlight text={conversation.lastMessage} query={searchQuery} />
                  </p>
                )}

                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-disabled)' }}>
                  <div className="flex items-center gap-3">
                    <span>{conversation.messageCount} 条消息</span>
                    {conversation.stockSymbol && (
                      <span className="px-2 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)', color: 'var(--accent-primary)' }}>
                        <SearchHighlight text={conversation.stockSymbol} query={searchQuery} />
                      </span>
                    )}
                  </div>
                  <span>{formatDate(conversation.lastActivity)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 p-3" style={{ borderTop: '1px solid var(--border-primary)' }}>
          <div className="min-w-0 text-[11px] leading-5" style={{ color: 'var(--text-muted)' }}>
            <p>{visibleConversations.length} 条对话 · 置顶仅保存在当前浏览器</p>
            {conversationListError && <p role="alert" style={{ color: 'var(--error)' }}>加载历史记录失败，请重试。</p>}
          </div>
          {hasMoreConversations ? (
            <button
              type="button"
              onClick={() => loadMoreConversations()}
              disabled={isLoadingMoreConversations || isLoadingConversations}
              className="shrink-0 rounded px-3 py-1.5 text-xs transition-colors hover:bg-[var(--bg-tertiary)] disabled:cursor-wait disabled:opacity-50"
              style={{ color: 'var(--accent-primary)' }}
            >
              {isLoadingMoreConversations ? '加载中…' : '加载更多'}
            </button>
          ) : conversationListError ? (
            <button type="button" onClick={() => loadConversations()} className="shrink-0 rounded px-3 py-1.5 text-xs" style={{ color: 'var(--accent-primary)' }}>
              重新加载
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
