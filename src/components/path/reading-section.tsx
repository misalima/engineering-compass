"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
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

function stripChapterNumber(title: string) {
  return title.replace(/^\d+\.\s*/, "").trim();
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

  const chapterBlocks = blocks.filter((block) => block.title && block.id);
  const total = chapterBlocks.length;

  return (
    <div>
      {blocks.map((block, index) => {
        if (block.title && block.id) {
          const chapterIndex = chapterBlocks.findIndex((c) => c.id === block.id) + 1;
          return (
            <section key={block.id} id={block.id} className="chapter prose scroll-mt-36">
              <div className="cnum">
                Chapter {chapterIndex} of {total}
              </div>
              <h2>{stripChapterNumber(block.title.replace(/\*\*/g, ""))}</h2>
              {block.body.trim() ? <Markdown className="prose">{block.body.trim()}</Markdown> : null}
            </section>
          );
        }
        if (block.body.trim()) {
          return <Markdown key={`intro-${index}`} className="prose" >{block.body.trim()}</Markdown>;
        }
        return null;
      })}
    </div>
  );
}

export function ReadingSection({
  reading,
  onActiveChapterChange,
}: {
  reading: string;
  onActiveChapterChange?: (index: number) => void;
}) {
  const chapters = useMemo(() => readingChapters(reading), [reading]);

  useEffect(() => {
    if (!onActiveChapterChange || chapters.length === 0) return;
    const elements = chapters
      .map((chapter) => document.getElementById(chapter.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) {
          const index = chapters.findIndex((c) => c.id === visible[0].target.id);
          if (index >= 0) onActiveChapterChange(index);
        }
      },
      { rootMargin: "-20% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] },
    );
    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [chapters, onActiveChapterChange]);

  if (!reading.trim()) return null;
  return <ReadingMarkdown reading={reading} />;
}

export function ChapterRail({
  chapters,
  activeIndex,
  after,
}: {
  chapters: { id: string; title: string }[];
  activeIndex: number;
  after?: ReactNode;
}) {
  if (chapters.length === 0) return null;
  return (
    <aside className="rail" aria-label="Chapters">
      <h2>Chapters</h2>
      <ol>
        {chapters.map((chapter, index) => (
          <li key={chapter.id}>
            <a
              href={`#${chapter.id}`}
              className={
                index === activeIndex ? "cur" : index < activeIndex ? "seen" : undefined
              }
              aria-current={index === activeIndex ? "location" : undefined}
            >
              {index + 1}. {stripChapterNumber(chapter.title)}
            </a>
          </li>
        ))}
      </ol>
      {after ? <div className="after">{after}</div> : null}
    </aside>
  );
}

export function useReadingProgress(chapterCount: number, activeIndex: number) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    function update() {
      const scrolled = window.scrollY;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = height > 0 ? scrolled / height : 0;
      setProgress(Math.min(1, Math.max(0, ratio)));
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const chapterProgress =
    chapterCount > 0 ? (activeIndex + 1) / chapterCount : progress;
  return Math.max(progress, chapterProgress * 0.15);
}
