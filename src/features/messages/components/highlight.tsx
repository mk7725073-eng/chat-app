/** Marks every occurrence of `query` (lower case) in `text`. */
export function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  const parts = text.split(
    new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"),
  );
  return parts.map((part, i) =>
    part.toLowerCase() === query ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity of their own
      <mark key={i} className="rounded-sm bg-[#ffe27a]">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
