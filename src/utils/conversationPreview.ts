function extractStructuredText(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    const parts = value.map(extractStructuredText);
    return parts.every((part) => part !== undefined) ? parts.filter(Boolean).join('\n') : undefined;
  }
  if (!value || typeof value !== 'object') return undefined;

  const block = value as Record<string, unknown>;
  if (typeof block.type === 'string' && !['text', 'markdown', 'mixed'].includes(block.type)) {
    return block.type === 'code' ? '代码片段' : '';
  }
  if (typeof block.text === 'string') return block.text;
  if (typeof block.type === 'string') {
    if (typeof block.content === 'string') return block.content;
    if (Array.isArray(block.content)) return extractStructuredText(block.content);
  }
  return undefined;
}

function extractMessageText(content: unknown): string {
  if (typeof content !== 'string') return extractStructuredText(content) || '';
  const trimmed = content.trimStart();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const text = extractStructuredText(JSON.parse(content));
      if (text !== undefined) return text;
    } catch {
      // 非结构化 JSON 仍作为用户原文处理。
    }
  }
  return content;
}

/** 从完整消息生成纯文本列表摘要；必须在解析结构化内容之后截短。 */
export function createConversationPreview(content: unknown, maxLength = 100): string {
  const text = extractMessageText(content);
  let fence: string | undefined;
  let hasCode = false;
  const lines: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const marker = rawLine.trimStart().match(/^(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) {
        fence = marker[1][0];
        hasCode = true;
      } else if (marker[1][0] === fence) {
        fence = undefined;
      }
      continue;
    }
    if (fence) continue;
    if (/^\s*(?:[-*_]\s*){3,}$/.test(rawLine)) continue;
    if (rawLine.includes('|') && /^[\s|:\-]+$/.test(rawLine)) continue;
    if (/^\s*\[[^\]]+\]:\s+\S+/.test(rawLine)) continue;

    lines.push(rawLine
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*(?:>\s*)+/, '')
      .replace(/^\s*(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s*)?/, '')
      .replace(/\|/g, ' '));
  }

  const entities: Record<string, string> = {
    '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'",
  };
  const plainText = lines.join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!?\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/(`+)([\s\S]*?)\1/g, '$2')
    .replace(/(\*\*|__)([\s\S]*?)\1/g, '$2')
    .replace(/~~([\s\S]*?)~~/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/(^|[\s(（])_([^_]+)_(?=$|[\s).,!?，。！？）])/g, '$1$2')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\\([\\`*{}\[\]()#+\-.!_>])/g, '$1')
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, (entity) => entities[entity])
    .replace(/\s+/g, ' ')
    .trim() || (hasCode ? '代码片段' : '');

  const characters = Array.from(plainText);
  if (maxLength <= 0) return '';
  return characters.length > maxLength
    ? characters.slice(0, maxLength - 1).join('').trimEnd() + '…'
    : plainText;
}
