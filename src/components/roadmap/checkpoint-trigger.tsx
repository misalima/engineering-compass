"use client";

import Link from "next/link";
import { useId, useRef, type CSSProperties } from "react";
import { Hammer, NotebookPen, X, ArrowUpRight } from "lucide-react";
import type { ProjectCheckpoint } from "@/roadmap/checkpoints";
import type { RoadmapTopic } from "@/roadmap/model";
import { topicHref } from "@/growth/links";

export function CheckpointTrigger({
  checkpoint,
  topics,
  className = "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] bg-ink px-4 py-3 text-left text-sm font-semibold text-canvas transition-opacity hover:opacity-85",
  style,
}: {
  checkpoint: ProjectCheckpoint;
  topics: Map<string, RoadmapTopic>;
  className?: string;
  style?: CSSProperties;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={className}
        style={style}
        data-checkpoint={checkpoint.id}
        aria-label={`Project checkpoint: ${checkpoint.title}`}
        onClick={() => dialog.current?.showModal()}
      >
        <Hammer aria-hidden="true" className="size-4 shrink-0" />
        <span>{checkpoint.title}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overscroll-contain overflow-y-auto rounded-[var(--radius-lg)] border border-line bg-surface-panel p-0 text-ink shadow-2xl backdrop:bg-black/45 backdrop:backdrop-blur-sm"
      >
        <div className="grid gap-6 p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-semibold text-accent">
                Optional project checkpoint
              </p>
              <h2
                id={`${id}-title`}
                className="font-display text-xl font-semibold"
              >
                {checkpoint.title}
              </h2>
              <p
                id={`${id}-description`}
                className="mt-2 text-sm leading-relaxed text-ink-muted"
              >
                {checkpoint.when}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close checkpoint"
              className="-mr-2 -mt-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-surface-raised hover:text-ink"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <section aria-label="Project suggestion" className="grid gap-3">
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <Hammer aria-hidden="true" className="size-4 text-accent" />
              {checkpoint.project.title}
            </h3>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {checkpoint.project.brief}
            </p>
            <p className="text-sm leading-relaxed text-ink-secondary">
              <strong className="font-semibold text-ink">Start small. </strong>
              {checkpoint.project.start}
            </p>
            <p className="text-sm leading-relaxed text-ink-secondary">
              <strong className="font-semibold text-ink">
                Keep building.{" "}
              </strong>
              {checkpoint.project.grow}
            </p>
            <div className="mt-1">
              <h4 className="mb-2 text-xs font-semibold text-ink-muted">
                Check your result
              </h4>
              <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-secondary">
                {checkpoint.project.verify.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </section>
          <section
            aria-label="Post and video ideas"
            className="grid gap-3 border-t border-line pt-5"
          >
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <NotebookPen aria-hidden="true" className="size-4 text-accent" />
              Explain what you learned
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              Use either idea for a blog post, a video or a private note. Focus
              on what you tried and the evidence you have.
            </p>
            <ul className="grid gap-4">
              {checkpoint.ideas.map((idea) => (
                <li key={idea.title}>
                  <h4 className="text-sm font-semibold">{idea.title}</h4>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                    {idea.angle}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <section
            aria-label="Knowledge to apply"
            className="border-t border-line pt-5"
          >
            <h3 className="mb-3 text-sm font-semibold">Knowledge to apply</h3>
            <ul className="grid gap-3">
              {checkpoint.bases.map((base) => (
                <li key={base.code}>
                  <Link
                    href={topicHref(base.code)}
                    className="text-sm font-medium text-accent hover:underline"
                  >
                    {topics.get(base.code)?.title ?? base.code}
                  </Link>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {base.scope}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-xs leading-relaxed text-ink-muted">
            Use the expense tracker as an example, or apply the same scope to
            your own project. Projects and posts can provide evidence; they
            never complete a competency automatically.
          </p>
          <Link
            href="/projects"
            className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-semibold text-accent hover:underline"
          >
            Projects & evidence{" "}
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </dialog>
    </>
  );
}
