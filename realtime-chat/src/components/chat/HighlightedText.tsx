import { splitByKeyword } from "@/lib/search";

/**
 * Hiện `text` và tô nổi những chỗ trùng với `keyword` (không phân biệt hoa thường).
 * Trả về các phần tử React chứ không phải chuỗi HTML nên nội dung tin nhắn không thể chèn mã vào trang.
 * Khối dùng chung (kết quả tìm kiếm ở sidebar...), nhận props như thẻ HTML.
 */
export function HighlightedText({
  text,
  keyword,
}: {
  text: string;
  keyword: string;
}) {
  return (
    <>
      {splitByKeyword(text, keyword).map((part, index) =>
        part.match ? (
          <mark key={index} className="rounded-sm bg-accent/40 text-inherit">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
