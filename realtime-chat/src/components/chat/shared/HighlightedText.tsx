import { splitByKeyword } from "@/lib/search";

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
