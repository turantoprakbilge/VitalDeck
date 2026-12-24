import React from 'react';

/**
 * Pure React Markdown subset renderer — ZERO dangerouslySetInnerHTML.
 * Supports `tone="dark"` so text stays high-contrast inside matte-carbon AI chat wells
 * regardless of whether the outer app theme is Broadsheet Light or Carbon Dark!
 */
function renderInline(text, keyPrefix, strongCls, codeCls) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0;
  let m;
  let idx = 0;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      parts.push(<strong key={`${keyPrefix}-${idx++}`} className={strongCls}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith('`')) {
      parts.push(<code key={`${keyPrefix}-${idx++}`} className={codeCls}>{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith('*')) {
      parts.push(<em key={`${keyPrefix}-${idx++}`}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function SafeMarkdown({ text, tone = 'auto' }) {
  const dark = tone === 'dark';
  const strongCls = dark ? 'font-semibold text-[#f4f1ea]' : 'font-semibold text-[var(--vd-ink)]';
  const bodyCls = dark ? 'text-sm leading-relaxed text-[#d7d2c8]' : 'text-sm leading-relaxed text-[var(--vd-ink-secondary)]';
  const headingCls = dark ? 'font-display font-semibold text-[#f4f1ea]' : 'font-display font-semibold text-[var(--vd-ink)]';
  const codeCls = dark
    ? 'rounded bg-[#262420] border border-[#3a3630] px-1 py-0.5 font-mono text-[0.85em] text-[#f4f1ea]'
    : 'rounded bg-[var(--vd-surface-alt)] px-1 py-0.5 font-mono text-[0.85em] text-[var(--vd-ink)]';

  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  let listItems = [];

  const flushList = (key) => {
    if (listItems.length) {
      blocks.push(
        <ul key={`ul-${key}`} className={`my-2 list-disc space-y-1 pl-5 ${bodyCls}`}>
          {listItems.map((li, i) => (
            <li key={i}>{renderInline(li, `li-${key}-${i}`, strongCls, codeCls)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(i);
      return;
    }
    if (trimmed.startsWith('### ')) {
      flushList(i);
      blocks.push(<h4 key={`h-${i}`} className={`mt-3 mb-1.5 text-base ${headingCls}`}>{renderInline(trimmed.slice(4), `h-${i}`, strongCls, codeCls)}</h4>);
    } else if (trimmed.startsWith('## ')) {
      flushList(i);
      blocks.push(<h3 key={`h2-${i}`} className={`mt-3 mb-1.5 text-lg ${headingCls}`}>{renderInline(trimmed.slice(3), `h2-${i}`, strongCls, codeCls)}</h3>);
    } else if (/^[-*•]\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^[-*•]\s+/, ''));
    } else {
      flushList(i);
      blocks.push(<p key={`p-${i}`} className={`my-1.5 ${bodyCls}`}>{renderInline(trimmed, `p-${i}`, strongCls, codeCls)}</p>);
    }
  });
  flushList('end');

  return <div className="space-y-0.5">{blocks}</div>;
}
