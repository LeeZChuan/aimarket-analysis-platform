import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.browser';
import type { ConversationListItem, PaginatedConversations } from '../src/types/conversation';
import { buildConversationHistory, mergeConversationPages } from '../src/utils/conversationHistory';
import { SearchHighlight } from '../src/components/AIAssistant/ConversationHistory/SearchHighlight';

const renderHighlight = (text: string, query: string) => renderToStaticMarkup(createElement(SearchHighlight, { text, query }));
const highlightedText = (html: string) => Array.from(html.matchAll(/<mark\b[^>]*>(.*?)<\/mark>/g), (match) => match[1]);
assert.deepEqual(highlightedText(renderHighlight('AAPL 涨势，aapl 关注', ' aApL ')), ['AAPL', 'aapl']);
assert.deepEqual(highlightedText(renderHighlight('风险提示：注意风险', '风险')), ['风险', '风险']);
assert.deepEqual(highlightedText(renderHighlight('EPS 1.2 vs 12', '.')), ['.'], 'special characters must match literally');
assert.deepEqual(highlightedText(renderHighlight('使用 C++ 与 [EPS]+ 指标', '[EPS]+')), ['[EPS]+']);
assert.deepEqual(highlightedText(renderHighlight('使用 C++ 分析', 'C++')), ['C++']);
assert.equal(renderHighlight('AAPL 原文', '  '), 'AAPL 原文');
assert.equal(renderHighlight('AAPL 原文', 'TSYY'), 'AAPL 原文');
const literalHtml = renderHighlight('<img src=x onerror=alert(1)>', '<img');
assert.equal(literalHtml.includes('<img'), false, 'message text must not become HTML elements');
assert.ok(literalHtml.includes('&lt;img'));

const storageValues = new Map<string, string>();
const storage = {
  getItem: (key: string) => storageValues.get(key) ?? null,
  setItem: (key: string, value: string) => { storageValues.set(key, value); },
  removeItem: (key: string) => { storageValues.delete(key); },
};
const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });

const { conversationService } = await import('../src/services/conversationService');
const { useConversationStore: history } = await import('../src/store/useConversationStore');
const { useConversationHistoryPreferences: preferences } = await import('../src/store/useConversationHistoryPreferences');
const originalGet = conversationService.getConversations;
const originalDelete = conversationService.deleteConversation;

const rows: ConversationListItem[] = Array.from({ length: 28 }, (_, index) => ({
  id: String(index + 1),
  title: `历史对话 ${index + 1}`,
  lastMessage: `摘要 ${index + 1}`,
  lastActivity: new Date(Date.UTC(2026, 11, 7, 0, 28 - index)),
  messageCount: 2,
  stockSymbol: index === 27 ? 'AAPL' : 'TSYY',
}));
const page = (items: ConversationListItem[], hasMore = false, cursor?: string): PaginatedConversations => ({
  conversations: items,
  total: rows.length,
  hasMore,
  cursor,
});
function resetHistory() {
  history.setState({
    conversationList: [],
    isLoadingConversations: false,
    isLoadingMoreConversations: false,
    hasMoreConversations: false,
    conversationsCursor: undefined,
    conversationListRemovedIds: [],
    conversationListFilter: undefined,
    conversationListRequestId: 0,
    conversationListError: null,
    useLocalMode: false,
    openTabs: [],
    activeConversation: null,
    activeConversationId: null,
    error: null,
  });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

try {
  resetHistory();
  const calls: Array<string | undefined> = [];
  conversationService.getConversations = async (_filter, limit, cursor) => {
    calls.push(cursor);
    if (cursor) {
      assert.equal(limit, 20);
      assert.equal(cursor, '20');
      return page([{ ...rows[19], title: '更新后的对话 20' }, ...rows.slice(20)]);
    }
    return page(rows.slice(0, 20), true, '20');
  };
  await history.getState().loadConversations();
  assert.equal(history.getState().conversationList.length, 20);
  assert.equal(history.getState().hasMoreConversations, true);
  await Promise.all([history.getState().loadMoreConversations(), history.getState().loadMoreConversations()]);
  assert.equal(history.getState().conversationList.length, 28, 'appended pages must be deduplicated');
  assert.equal(history.getState().conversationList.find((item) => item.id === '20')?.title, '更新后的对话 20');
  assert.equal(history.getState().hasMoreConversations, false);
  assert.deepEqual(calls, [undefined, '20'], 'repeated load-more clicks must not duplicate requests');

  resetHistory();
  conversationService.getConversations = async () => page(rows.slice(0, 20), true, '20');
  await history.getState().loadConversations();
  conversationService.getConversations = async () => { throw new Error('下一页加载失败'); };
  await history.getState().loadMoreConversations();
  assert.equal(history.getState().conversationList.length, 20, 'failed pagination must retain existing rows');
  assert.equal(history.getState().conversationsCursor, '20', 'failed pagination must remain retryable');
  assert.equal(history.getState().isLoadingMoreConversations, false);
  conversationService.getConversations = async () => page(rows.slice(20));
  await history.getState().loadMoreConversations();
  assert.equal(history.getState().conversationList.length, 28);
  assert.equal(history.getState().conversationListError, null);

  resetHistory();
  const oldRequest = deferred<PaginatedConversations>();
  const newRequest = deferred<PaginatedConversations>();
  let requestCount = 0;
  conversationService.getConversations = () => (++requestCount === 1 ? oldRequest.promise : newRequest.promise);
  const oldLoad = history.getState().loadConversations();
  const newLoad = history.getState().loadConversations();
  newRequest.resolve(page([rows[1]]));
  await newLoad;
  oldRequest.resolve(page([rows[0]]));
  await oldLoad;
  assert.deepEqual(history.getState().conversationList.map((item) => item.id), ['2'], 'stale responses must not replace a refreshed list');

  resetHistory();
  conversationService.getConversations = async () => page(rows.slice(0, 20), true, '20');
  await history.getState().loadConversations();
  const oldMore = deferred<PaginatedConversations>();
  conversationService.getConversations = () => oldMore.promise;
  const pendingMore = history.getState().loadMoreConversations();
  conversationService.getConversations = async () => page([rows[2]]);
  await history.getState().loadConversations();
  oldMore.resolve(page(rows.slice(20)));
  await pendingMore;
  assert.deepEqual(history.getState().conversationList.map((item) => item.id), ['3'], 'old pagination must not append into a refreshed list');

  const owner = 'demo@example.com';
  const otherOwner = 'another@example.com';
  preferences.getState().pinConversation(owner, rows[27]);
  let pins = preferences.getState().pinnedByOwner[owner];
  const pinnedHistory = buildConversationHistory(rows.slice(0, 20), pins);
  assert.equal(pinnedHistory[0].id, '28', 'pins from older pages must remain visible before loading that page');
  assert.equal(pinnedHistory.length, 21);
  const saved = storage.getItem('conversation-history-preferences');
  assert.ok(saved);
  preferences.setState({ pinnedByOwner: {} });
  storage.setItem('conversation-history-preferences', saved);
  await preferences.persist.rehydrate();
  pins = preferences.getState().pinnedByOwner[owner];
  assert.equal(buildConversationHistory(rows.slice(0, 20), pins)[0].id, '28', 'pins must survive storage rehydration');
  preferences.getState().pinConversation(otherOwner, rows[5]);
  assert.deepEqual(Object.keys(preferences.getState().pinnedByOwner[otherOwner]), ['6']);
  assert.deepEqual(Object.keys(preferences.getState().pinnedByOwner[owner]), ['28'], 'accounts must keep separate pins');
  assert.equal(buildConversationHistory([], preferences.getState().pinnedByOwner[otherOwner])[0].id, '6');

  const updated = { ...rows[27], title: '最新的 AAPL 标题', lastMessage: '新的纯文本摘要' };
  const pinnedAt = pins['28'].pinnedAt;
  preferences.getState().syncPinnedConversations(owner, [updated]);
  pins = preferences.getState().pinnedByOwner[owner];
  assert.equal(pins['28'].conversation.title, updated.title);
  assert.equal(pins['28'].pinnedAt, pinnedAt, 'refreshing metadata must preserve pin order');
  assert.equal(buildConversationHistory(rows, pins).length, 28, 'a loaded pin must not appear twice');
  assert.deepEqual(buildConversationHistory([], pins, 'aapl').map((item) => item.id), ['28']);
  assert.deepEqual(buildConversationHistory([], pins, '纯文本摘要').map((item) => item.id), ['28']);

  preferences.getState().unpinConversation(owner, '28');
  assert.equal(buildConversationHistory(rows, preferences.getState().pinnedByOwner[owner])[0].id, '1', 'unpin must restore chronological order');
  assert.equal(mergeConversationPages(rows.slice(0, 20), rows.slice(19)).length, 28);

  resetHistory();
  history.setState({ conversationList: rows });
  conversationService.deleteConversation = async () => { throw new Error('删除失败'); };
  assert.equal(await history.getState().deleteConversation('28'), false);
  assert.equal(history.getState().conversationList.length, 28, 'failed deletion must retain the row');
  conversationService.deleteConversation = async () => {};
  assert.equal(await history.getState().deleteConversation('28'), true);
  assert.equal(history.getState().conversationList.some((item) => item.id === '28'), false);

  // 删除较早页中的置顶记录时，即使下一页请求已经在途，也不能把记录加回来。
  resetHistory();
  history.setState({ conversationList: rows.slice(0, 20), hasMoreConversations: true, conversationsCursor: '20' });
  const pageDuringDeletion = deferred<PaginatedConversations>();
  conversationService.getConversations = () => pageDuringDeletion.promise;
  const loadingDuringDeletion = history.getState().loadMoreConversations();
  await history.getState().deleteConversation('28');
  pageDuringDeletion.resolve(page(rows.slice(20)));
  await loadingDuringDeletion;
  assert.equal(history.getState().conversationList.some((item) => item.id === '28'), false, 'late pagination must not restore deleted records');

  console.log('conversationHistory tests passed');
} finally {
  conversationService.getConversations = originalGet;
  conversationService.deleteConversation = originalDelete;
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
}
