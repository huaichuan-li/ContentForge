import type { ReactNode } from 'react';
import type { CitationItem } from '@/shared/types';

interface MarkdownPreviewProps {
  markdown: string;
  citations: CitationItem[];
  activeRefIndex: number | null;
  onCitationClick: (refIndex: number) => void;
  seamless?: boolean;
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
          className={`mx-0.5 inline-flex items-center rounded-full border px-1.5 py-0.5 align-baseline font-mono text-[11px] font-medium transition-colors ${
            isActive
              ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
              : 'border-[#d1d1cd] bg-[#f2efe9] text-[#27251e] hover:border-[#016a71] hover:bg-[#016a71] hover:text-[#faf8f5]'
          }`}
        >
          [{refNum}]
        </button>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-medium text-[#000000]">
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
          className="rounded-[6px] border border-[#e5e3de] bg-[#f4f1ea] px-1.5 py-0.5 font-mono text-[13px] text-[#27251e]"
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
          className="text-[#27251e] underline decoration-[#d1d1cd] underline-offset-4 transition-colors hover:text-[#016a71] hover:decoration-[#016a71]"
        >
          {label}
        </a>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-[#72706b]">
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
  | { type: 'image'; alt: string; url: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; text: string };

function isSafeMarkdownImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^(https?:\/\/[^\s<>"]+|data:image\/(?:png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+)$/i.test(
    trimmed,
  );
}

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

    const imageMatch = trimmed.match(/^!\[([^\]]*)\]\((\S+)\)$/);
    if (imageMatch) {
      const alt = imageMatch[1].trim();
      const url = imageMatch[2].trim();
      if (isSafeMarkdownImageUrl(url)) {
        blocks.push({ type: 'image', alt, url });
      }
      i += 1;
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
  seamless = false,
}: MarkdownPreviewProps) {
  const blocks = parseBlocks(markdown);

  if (blocks.length === 0) {
    return (
      <div
        className={
          seamless
            ? 'px-2 py-12 text-center text-[14px] font-normal text-[#92918b]'
            : 'rounded-[12px] border border-dashed border-[#d1d1cd] bg-[#faf8f5] px-6 py-12 text-center text-[14px] font-normal text-[#92918b]'
        }
      >
        正文暂为空，请切换到「编辑」或「双栏对照」撰写内容。
      </div>
    );
  }

  return (
    <article
      className={
        seamless
          ? 'space-y-4 text-[16px] font-normal leading-[1.7] text-[#27251e]'
          : 'space-y-4 rounded-[12px] border border-[#e5e3de] bg-[#faf8f5]/60 px-6 py-6 text-[16px] font-normal leading-[1.65] text-[#27251e]'
      }
    >
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        switch (block.type) {
          case 'h1':
            return (
              <h1
                key={key}
                className="text-[20px] font-medium leading-[1.35] text-[#27251e]"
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
                className="mt-6 border-l-2 border-[#27251e] pl-3 text-[17px] font-medium leading-[1.4] text-[#27251e]"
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
                className="mt-4 text-[15px] font-medium leading-[1.45] text-[#27251e]"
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
            return <hr key={key} className="my-4 border-[#e5e3de]" />;
          case 'image':
            return (
              <figure key={key} className="my-4 space-y-2">
                <div className="overflow-hidden rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-1.5">
                  <img
                    src={block.url}
                    alt={block.alt || '文章配图'}
                    className="mx-auto max-h-[420px] w-full rounded-[8px] object-contain"
                  />
                </div>
                {block.alt ? (
                  <figcaption className="text-center text-[12px] font-normal text-[#92918b]">
                    {block.alt}
                  </figcaption>
                ) : null}
              </figure>
            );
          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="rounded-r-[12px] border-l-2 border-[#d1d1cd] bg-[#f4f1ea] px-4 py-3 text-[14px] leading-[1.6] text-[#72706b]"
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
                className="list-disc space-y-1.5 pl-5 text-[#27251e]"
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
                className="list-decimal space-y-1.5 pl-5 text-[#27251e]"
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
              <p key={key} className="text-[#27251e]">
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
