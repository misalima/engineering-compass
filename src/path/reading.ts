export type ReadingChapter = {
  id: string;
  title: string;
};

/** Collect `##` headings from reading Markdown for an in-page table of contents. */
export function readingChapters(markdown: string): ReadingChapter[] {
  const chapters: ReadingChapter[] = [];
  const seen = new Map<string, number>();
  for (const line of markdown.split("\n")) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const title = match[1].replace(/[*_`]/g, "").trim();
    if (!title) continue;
    const base =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "section";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count + 1}`;
    chapters.push({ id, title });
  }
  return chapters;
}
