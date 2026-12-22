import type { ReactNode } from "react";

import { mentionPattern } from "@/lib/mentions";

const QUOTE_LINE = /^>\s?(.*)$/;

const CODE_BLOCK = /```\n?([\s\S]*?)```/g;

// Nhóm 1: `code`; nhóm 2: *đậm* / _nghiêng_ / ~gạch~ (không dính chữ liền kề để snake_case_name không thành chữ nghiêng); nhóm 3: link.
const INLINE_TOKEN =
  /(`[^`\n]+`)|(?<![\p{L}\p{N}])(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)(?![\p{L}\p{N}])|(https?:\/\/[^\s<]+)/gu;

function highlightMentions(
  text: string,
  keyPrefix: string,
  mentions: RegExp | null,
): ReactNode[] {
  if (!mentions) return [text];

  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const match of text.matchAll(mentions)) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    nodes.push(
      <span
        key={`${keyPrefix}-m${match.index}`}
        className="rounded-sm bg-accent/20 px-0.5 font-semibold text-ink"
      >
        {match[0]}
      </span>,
    );
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));

  return nodes;
}

function formatInline(
  text: string,
  keyPrefix: string,
  mentions: RegExp | null,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const match of text.matchAll(INLINE_TOKEN)) {
    const [whole, code, styled, url] = match;
    const start = match.index;
    const key = `${keyPrefix}-${start}`;

    if (start > cursor) {
      nodes.push(
        ...highlightMentions(text.slice(cursor, start), key, mentions),
      );
    }

    if (code) {
      nodes.push(
        <code
          key={key}
          className="rounded-input border border-rule bg-paper-2 px-1 py-0.5 font-mono text-[0.9em] text-ink"
        >
          {code.slice(1, -1)}
        </code>,
      );
    } else if (styled) {
      const inner = formatInline(styled.slice(1, -1), key, mentions);
      const marker = styled[0];

      if (marker === "*") {
        nodes.push(<strong key={key}>{inner}</strong>);
      } else if (marker === "_") {
        nodes.push(<em key={key}>{inner}</em>);
      } else {
        nodes.push(<s key={key}>{inner}</s>);
      }
    } else if (url) {
      // Dấu câu ở cuối không thuộc về link.
      const link = url.replace(/[.,;:!?)\]]+$/, "");

      nodes.push(
        <a
          key={key}
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-2 underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {link}
        </a>,
      );

      const trailing = url.slice(link.length);
      if (trailing) {
        nodes.push(trailing);
      }
    }

    cursor = start + whole.length;
  }

  if (cursor < text.length) {
    nodes.push(
      ...highlightMentions(
        text.slice(cursor),
        `${keyPrefix}-${cursor}`,
        mentions,
      ),
    );
  }

  return nodes;
}

function formatLines(
  text: string,
  keyPrefix: string,
  mentions: RegExp | null,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let plainLines: string[] = [];
  let quoteLines: string[] = [];
  let lineIndex = 0;

  const flushPlain = () => {
    if (plainLines.length === 0) return;
    // Giữ \n giữa các dòng vì khung tin dùng whitespace-pre-wrap.
    nodes.push(
      ...formatInline(
        plainLines.join("\n"),
        `${keyPrefix}p${lineIndex}`,
        mentions,
      ),
    );
    plainLines = [];
  };

  const flushQuote = () => {
    if (quoteLines.length === 0) return;
    const key = `${keyPrefix}q${lineIndex}`;
    nodes.push(
      <blockquote key={key} className="my-0.5 border-l-4 border-rule-2 pl-3 text-ink-2">
        {formatInline(quoteLines.join("\n"), key, mentions)}
      </blockquote>,
    );
    quoteLines = [];
  };

  for (const line of text.split("\n")) {
    const quote = QUOTE_LINE.exec(line);

    if (quote) {
      flushPlain();
      quoteLines.push(quote[1]);
    } else {
      flushQuote();
      plainLines.push(line);
    }
    lineIndex += 1;
  }

  flushPlain();
  flushQuote();

  return nodes;
}

export function formatMessage(
  content: string,
  mentionNames: string[] = [],
): ReactNode[] {
  const mentions = mentionPattern(mentionNames);
  const text = mentions ? content.normalize("NFC") : content;
  const nodes: ReactNode[] = [];
  let cursor = 0;

  // Tách khối ``` trước vì bên trong khối code không định dạng gì nữa.
  for (const match of text.matchAll(CODE_BLOCK)) {
    const start = match.index;

    if (start > cursor) {
      nodes.push(...formatLines(text.slice(cursor, start), `t${cursor}`, mentions));
    }

    nodes.push(
      <pre
        key={`b${start}`}
        className="my-1 overflow-x-auto rounded-input border border-rule bg-paper-2 px-3 py-2 font-mono text-sm text-ink"
      >
        <code>{match[1].replace(/\n$/, "")}</code>
      </pre>,
    );

    cursor = start + match[0].length;
  }

  if (cursor < text.length) {
    nodes.push(...formatLines(text.slice(cursor), `t${cursor}`, mentions));
  }

  return nodes;
}
