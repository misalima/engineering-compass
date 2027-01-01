import { Markdown } from "@/components/markdown";
import { readingChapters } from "@/path/reading";

function slugify(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "section"
  );
}

export function ReadingSection({ reading }: { reading: string }) {
  const chapters = readingChapters(reading);
  if (!reading.trim()) return null;

  return (
    <div className="grid gap-5">
      {chapters.length > 1 ? (
        <nav
          aria-label="Reading chapters"
          className="rounded-[var(--radius-sm)] bg-surface-raised px-4 py-3"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
            In this reading
          </p>
          <ol className="mt-2 grid gap-1">
            {chapters.map((chapter) => (
              <li key={chapter.id}>
                <a
                  href={`#${chapter.id}`}
                  className="text-sm text-accent hover:text-accent-hover"
                >
                  {chapter.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <ReadingMarkdown reading={reading} />
    </div>
  );
}

function ReadingMarkdown({ reading }: { reading: string }) {
  const blocks: { id?: string; title?: string; body: string }[] = [];
  let current: { id?: string; title?: string; body: string } = { body: "" };
  const seen = new Map<string, number>();

  for (const line of reading.split("\n")) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (match) {
      if (current.title || current.body.trim()) blocks.push(current);
      const title = match[1].replace(/[*_`]/g, "").trim();
      const base = slugify(title);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count + 1}`;
      current = { id, title: match[1].trim(), body: "" };
      continue;
    }
    current.body += `${line}\n`;
  }
  if (current.title || current.body.trim()) blocks.push(current);

  return (
    <div className="grid gap-6">
      {blocks.map((block, index) =>
        block.title && block.id ? (
          <section key={block.id} className="grid gap-3">
            <h3
              id={block.id}
              className="scroll-mt-24 font-display text-lg font-semibold tracking-tight"
            >
              {block.title.replace(/\*\*/g, "")}
            </h3>
            {block.body.trim() ? <Markdown>{block.body.trim()}</Markdown> : null}
          </section>
        ) : block.body.trim() ? (
          <Markdown key={`intro-${index}`}>{block.body.trim()}</Markdown>
        ) : null,
      )}
    </div>
  );
}
