interface SearchHighlightProps {
  text: string;
  query: string;
}

export function SearchHighlight({ text, query }: SearchHighlightProps) {
  const keyword = query.trim();
  if (!keyword) return <>{text}</>;

  // 搜索词按普通文字匹配，括号、加号等字符不会被当作正则表达式。
  const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escapedKeyword})`, 'gi'));

  return <>{parts.map((part, index) => index % 2 === 1 ? (
    <mark
      key={index}
      className="rounded-sm"
      style={{ background: 'rgba(var(--warning-rgb), 0.24)', color: 'var(--text-primary)' }}
    >
      {part}
    </mark>
  ) : part)}</>;
}
