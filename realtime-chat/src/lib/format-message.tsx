import type { ReactNode } from "react";

/**
 * Định dạng chữ kiểu Slack. Hàm này trả về các phần tử React, KHÔNG sinh ra chuỗi HTML,
 * nên nội dung người dùng gõ không thể chèn thẻ <script> hay mã độc vào trang.
 *
 *   *đậm*   _nghiêng_   ~gạch ngang~   `code`   ```khối code```   https://link
 *   > trích dẫn (dòng bắt đầu bằng dấu >)
 */

// Một dòng trích dẫn: "> nội dung" (dấu cách sau > có cũng được, không có cũng được).
const QUOTE_LINE = /^>\s?(.*)$/;

// Khối code nhiều dòng: ```...```
const CODE_BLOCK = /```\n?([\s\S]*?)```/g;

// Các kiểu định dạng trong một dòng. Mỗi nhóm trong ngoặc là một kiểu:
//   nhóm 1: `code`
//   nhóm 2: *đậm* / _nghiêng_ / ~gạch~ (phải đứng riêng, không dính vào chữ liền kề,
//           để "snake_case_name" không bị biến thành chữ nghiêng)
//   nhóm 3: đường link http/https
const INLINE_TOKEN =
  /(`[^`\n]+`)|(?<![\p{L}\p{N}])(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)(?![\p{L}\p{N}])|(https?:\/\/[^\s<]+)/gu;

/** Xử lý phần chữ trong một dòng (không có khối code). */
function formatInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const match of text.matchAll(INLINE_TOKEN)) {
    const [whole, code, styled, url] = match;
    const start = match.index;
    const key = `${keyPrefix}-${start}`;

    // Chữ thường nằm giữa hai đoạn được định dạng.
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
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
      // Bên trong *đậm* vẫn có thể có _nghiêng_, nên gọi lại chính hàm này.
      const inner = formatInline(styled.slice(1, -1), key);
      const marker = styled[0];

      if (marker === "*") {
        nodes.push(<strong key={key}>{inner}</strong>);
      } else if (marker === "_") {
        nodes.push(<em key={key}>{inner}</em>);
      } else {
        nodes.push(<s key={key}>{inner}</s>);
      }
    } else if (url) {
      // Dấu câu ở cuối ("xem https://a.com.") không thuộc về link.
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
    nodes.push(text.slice(cursor));
  }

  return nodes;
}

/**
 * Xử lý một đoạn chữ (không có khối code): gom các dòng liền nhau bắt đầu bằng ">" thành
 * một khung trích dẫn, các dòng còn lại định dạng như thường.
 */
function formatLines(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let plainLines: string[] = [];
  let quoteLines: string[] = [];
  // Vị trí dòng (dùng làm key cho React, để mỗi phần tử có key khác nhau).
  let lineIndex = 0;

  const flushPlain = () => {
    if (plainLines.length === 0) return;
    // Giữ nguyên dấu xuống dòng giữa các dòng thường (khung tin nhắn dùng whitespace-pre-wrap).
    nodes.push(...formatInline(plainLines.join("\n"), `${keyPrefix}p${lineIndex}`));
    plainLines = [];
  };

  const flushQuote = () => {
    if (quoteLines.length === 0) return;
    const key = `${keyPrefix}q${lineIndex}`;
    nodes.push(
      <blockquote key={key} className="my-0.5 border-l-4 border-rule-2 pl-3 text-ink-2">
        {formatInline(quoteLines.join("\n"), key)}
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

  // Không cần thêm "\n" trước/sau khung trích dẫn: <blockquote> là khối nên tự xuống dòng.
  return nodes;
}

/** Biến nội dung một tin nhắn thành các phần tử React đã định dạng. */
export function formatMessage(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  // Bước 1: tách các khối ``` ``` ra trước, vì bên trong khối code không định dạng gì nữa.
  for (const match of text.matchAll(CODE_BLOCK)) {
    const start = match.index;

    if (start > cursor) {
      nodes.push(...formatLines(text.slice(cursor, start), `t${cursor}`));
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

  // Bước 2: phần còn lại là chữ thường: tách trích dẫn, rồi định dạng trong dòng.
  if (cursor < text.length) {
    nodes.push(...formatLines(text.slice(cursor), `t${cursor}`));
  }

  return nodes;
}
