import type { ReactNode } from 'react';
import type { CitationItem } from '@/shared/types';

interface MarkdownPreviewProps {
  markdown: string;
  citations: CitationItem[];
  activeRefIndex: number | null;
  onCitationClick: (refIndex: number) => void;
}

const INLINE_TOKEN_REGEX =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\[(\d+)\]|\*[^*]+\*)/g;

function renderInlineNodes(
  text: string,
  citations: CitationItem[],
  activeRefIndex: number | null,
  onCitationClick: (refIndex: number) => void,
  keyPrefix: string,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;

  for (const match of text.matchAll(INLINE_TOKEN_REGEX)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }

    const token = match[0];
    const citationNumStr = match[2];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (citationNumStr !== undefined) {
      const refNum = Number(citationNumStr);
      const matchedCitation = citations.find((c) => c.ref_index === refNum);
      const isActive = activeRefIndex === refNum;
      const tooltip = matchedCitation
        ? `[${refNum}] ${matchedCitation.source_name} · ${matchedCitation.title}（点击定位左侧原文核验）`
        : `定位来源 [${refNum}]`;

      nodes.push(
        <button
          key={key}
          type="button"
          onClick={() => onCitationClick(refNum)}
          title={tooltip}
          className={`mx-0.5 inline-flex items-center rounded px-1.5 py-0.5 align-baseline font-mono text-[11px] font-semibold transition-all ${
            isActive
              ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300'
              : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-indigo-400 hover:bg-indigo-600 hover:text-white'
          }`}
        >
          [{refNum}]
        </button>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-900">
          {renderInlineNodes(
            token.slice(2, -2),
            citations,
            activeRefIndex,
            onCitationClick,
            `${key}-b`,
          )}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const splitIdx = token.indexOf('](');
      const label = token.slice(1, splitIdx);
      const href = token.slice(splitIdx + 2, -1);
      nodes.push(
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-800"
        >
          {label}
        </a>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-slate-700">
          {token.slice(1, -1)}
        </em>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = matchIndex + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

type BlockItem =
  | { type: 'h1' | 'h2' | 'h3'; text: string }
  | { type: 'hr' }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; text: string };

function parseBlocks(markdown: string): BlockItem[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: BlockItem[] = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'h3', text: trimmed.slice(4) });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'h2', text: trimmed.slice(3) });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'h1', text: trimmed.slice(2) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s|> |[-*+]\s|\d+\.\s|---+$|\*\*\*+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'p', text: paraLines.join(' ') });
  }

  return blocks;
}

export function MarkdownPreview({
  markdown,
  citations,
  activeRefIndex,
  onCitationClick,
}: MarkdownPreviewProps) {
  const blocks = parseBlocks(markdown);

  if (blocks.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center text-sm text-slate-400">
        正文暂为空，请切换到编辑模式输入内容或点击上方「一键生成初稿」。
      </div>
    );
  }

  return (
    <article className="space-y-4 rounded-xl border border-slate-200 bg-white px-6 py-6 text-[15px] leading-[1.8] text-slate-800 shadow-inner">
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        switch (block.type) {
          case 'h1':
            return (
              <h1
                key={key}
                className="text-xl font-bold leading-snug text-slate-900"
              >
                {renderInlineNodes(
                  block.text,
                  citations,
                  activeRefIndex,
                  onCitationClick,
                  key,
                )}
              </h1>
            );
          case 'h2':
            return (
              <h2
                key={key}
                className="mt-5 border-l-4 border-indigo-600 pl-3 text-[17px] font-bold leading-snug text-slate-900"
              >
                {renderInlineNodes(
                  block.text,
                  citations,
                  activeRefIndex,
                  onCitationClick,
                  key,
                )}
              </h2>
            );
          case 'h3':
            return (
              <h3
                key={key}
                className="mt-4 text-[15px] font-semibold text-slate-900"
              >
                {renderInlineNodes(
                  block.text,
                  citations,
                  activeRefIndex,
                  onCitationClick,
                  key,
                )}
              </h3>
            );
          case 'hr':
            return <hr key={key} className="my-4 border-slate-200" />;
          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="rounded-r-lg border-l-4 border-indigo-400 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600"
              >
                {block.lines.map((line, lIdx) => (
                  <p key={`${key}-q-${lIdx}`}>
                    {renderInlineNodes(
                      line,
                      citations,
                      activeRefIndex,
                      onCitationClick,
                      `${key}-q-${lIdx}`,
                    )}
                  </p>
                ))}
              </blockquote>
            );
          case 'ul':
            return (
              <ul
                key={key}
                className="list-disc space-y-1.5 pl-5 text-slate-700"
              >
                {block.items.map((item, iIdx) => (
                  <li key={`${key}-li-${iIdx}`}>
                    {renderInlineNodes(
                      item,
                      citations,
                      activeRefIndex,
                      onCitationClick,
                      `${key}-li-${iIdx}`,
                    )}
                  </li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol
                key={key}
                className="list-decimal space-y-1.5 pl-5 text-slate-700"
              >
                {block.items.map((item, iIdx) => (
                  <li key={`${key}-ol-${iIdx}`}>
                    {renderInlineNodes(
                      item,
                      citations,
                      activeRefIndex,
                      onCitationClick,
                      `${key}-ol-${iIdx}`,
                    )}
                  </li>
                ))}
              </ol>
            );
          case 'p':
            return (
              <p key={key} className="text-slate-800">
                {renderInlineNodes(
                  block.text,
                  citations,
                  activeRefIndex,
                  onCitationClick,
                  key,
                )}
              </p>
            );
        }
      })}
    </article>
  );
}
