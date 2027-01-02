"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Markdown } from "@/components/markdown";
import { FollowUps } from "@/components/path/follow-ups";
import { PathChecklist } from "@/components/path/checklist";
import {
  ChapterRail,
  ReadingSection,
  useReadingProgress,
} from "@/components/path/reading-section";
import { StatusControls } from "@/components/path/status-controls";
import { topicHref } from "@/path/catalog";
import type { PathTopic, PathTopicStatus } from "@/path/types";

function stripLeadingExerciseHeading(markdown: string) {
  return markdown.replace(/^##\s+Exercise(?:\s*[:.—-].*)?\s*\n+/i, "").trim();
}

function PlayIcon() {
  return (
    <span className="play" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M8 5.5v13l10-6.5z" />
      </svg>
    </span>
  );
}

export function TopicReader({
  topic,
  status,
  checkedItems,
  moduleTitle,
  moduleNumber,
  topicIndex,
  topicTotal,
  chapters,
  previousId,
  nextId,
  previousTitle,
  nextTitle,
}: {
  topic: PathTopic;
  status: PathTopicStatus;
  checkedItems: string[];
  moduleTitle: string;
  moduleNumber: number;
  topicIndex: number;
  topicTotal: number;
  chapters: { id: string; title: string }[];
  previousId: string | null;
  nextId: string | null;
  previousTitle: string | null;
  nextTitle: string | null;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const onActiveChapterChange = useCallback((index: number) => {
    setActiveIndex(index);
  }, []);
  const progress = useReadingProgress(chapters.length, activeIndex);
  const shortTitle = useMemo(() => {
    const parts = topic.title.split(/\s+/);
    return parts.length > 4 ? `${parts.slice(0, 4).join(" ")}…` : topic.title;
  }, [topic.title]);

  const checklistDone = topic.checklist.filter((item) =>
    checkedItems.includes(item.id),
  ).length;

  const afterLinks: ReactNode = (
    <>
      {topic.sources.length > 0 ? (
        <a href="#sources">Sources · {topic.sources.length}</a>
      ) : null}
      {topic.videos.length > 0 ? (
        <a href="#videos">Videos · {topic.videos.length}</a>
      ) : null}
      <a href="#interview">Interview question</a>
      {topic.followUps.length > 0 ? (
        <a href="#follow-ups">Follow-ups · {topic.followUps.length}</a>
      ) : null}
      {topic.exercise.trim() ? <a href="#exercise">Exercise</a> : null}
      <a href="#checklist">
        Checklist · {checklistDone}/{topic.checklist.length}
      </a>
    </>
  );

  return (
    <>
      <div className="reader-bar">
        <div className="inner">
          <Link className="back" href="/">
            ← Path
          </Link>
          <span className="crumb">
            <span className="mod">{moduleTitle} · </span>
            Topic {topicIndex} of {topicTotal} · <b>{shortTitle}</b>
          </span>
          {chapters.length > 0 ? (
            <label className="chap">
              <span className="sr-only">Chapter</span>
              <select
                aria-label="Chapter"
                value={chapters[activeIndex]?.id ?? chapters[0]?.id}
                onChange={(event) => {
                  const id = event.target.value;
                  const index = chapters.findIndex((c) => c.id === id);
                  if (index >= 0) setActiveIndex(index);
                  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                style={{
                  border: 0,
                  background: "transparent",
                  color: "inherit",
                  font: "inherit",
                  paddingRight: "1.25rem",
                  maxWidth: "14rem",
                }}
              >
                {chapters.map((chapter, index) => (
                  <option key={chapter.id} value={chapter.id}>
                    Chapter {index + 1} of {chapters.length}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <div className="progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>

      <div className="reader">
        <article className="article">
          <div className="topic-eyebrow">
            <span>
              Module {moduleNumber}: {moduleTitle}
            </span>
            <span>
              Topic {topicIndex} of {topicTotal}
            </span>
          </div>
          <h1>{topic.title}</h1>
          <p className="dek">{topic.summary}</p>
          <div className="topic-meta">
            <span>
              {chapters.length > 0
                ? `${chapters.length} chapter${chapters.length === 1 ? "" : "s"}`
                : "Reading"}
            </span>
            {topic.status === "draft" ? (
              <span>Draft content, being researched</span>
            ) : null}
            <StatusControls topicId={topic.id} status={status} />
          </div>

          {topic.reading.trim() ? (
            <div style={{ marginTop: 28 }}>
              <ReadingSection
                reading={topic.reading}
                onActiveChapterChange={onActiveChapterChange}
              />
            </div>
          ) : null}

          {topic.sources.length > 0 ? (
            <section className="block" id="sources">
              <h2>Sources</h2>
              <ul className="res">
                {topic.sources.map((source) => (
                  <li key={`${source.url}-${source.title}`}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer">
                      <span>
                        <b>{source.title}</b>
                        <small>
                          {source.author} · {source.type}
                        </small>
                      </span>
                      <span className="dur" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {topic.videos.length > 0 ? (
            <section className="block" id="videos">
              <h2>Videos</h2>
              <p className="sub">Opens on YouTube in a new tab.</p>
              <ul className="res">
                {topic.videos.map((video) => (
                  <li key={`${video.url}-${video.title}`}>
                    <a href={video.url} target="_blank" rel="noopener noreferrer">
                      <span>
                        <b>
                          <PlayIcon />
                          {video.title}
                        </b>
                        <small>
                          {video.channel} · YouTube
                        </small>
                      </span>
                      <span className="dur">{video.duration ?? ""}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="block" id="interview">
            <h2>Interview question</h2>
            <div className="qa">
              <p className="q">{topic.interviewQuestion.question}</p>
              <details>
                <summary>Answer tips</summary>
                <div style={{ paddingTop: 12 }}>
                  <Markdown className="prose">{topic.interviewQuestion.tips}</Markdown>
                </div>
              </details>
            </div>
          </section>

          {topic.followUps.length > 0 ? (
            <section className="block" id="follow-ups">
              <h2>Follow-ups</h2>
              <p className="sub">Try answering first, then expand for an outline.</p>
              <FollowUps items={topic.followUps} />
            </section>
          ) : null}

          {topic.exercise.trim() ? (
            <section className="block" id="exercise">
              <h2>Exercise</h2>
              <div className="exercise">
                <Markdown className="prose">
                  {stripLeadingExerciseHeading(topic.exercise)}
                </Markdown>
              </div>
            </section>
          ) : null}

          <section className="block" id="checklist">
            <h2>Checklist</h2>
            <p className="sub">
              Mark these when they are true. This is what “Mastered” means for this
              topic.
            </p>
            <div style={{ marginTop: 4, marginBottom: 16 }}>
              <StatusControls topicId={topic.id} status={status} className="status-inline" />
            </div>
            <PathChecklist
              topicId={topic.id}
              items={topic.checklist}
              checkedItems={checkedItems}
              showMasterAction
            />
          </section>

          <nav className="topicnav" aria-label="Topic navigation">
            {previousId ? (
              <Link href={topicHref(previousId)}>
                <small>← Previous topic</small>
                <b>{previousTitle}</b>
              </Link>
            ) : (
              <span />
            )}
            {nextId ? (
              <Link className="nx" href={topicHref(nextId)}>
                <small>Next topic →</small>
                <b>{nextTitle}</b>
              </Link>
            ) : (
              <Link className="nx" href="/">
                <small>Back to Path</small>
                <b>Continue</b>
              </Link>
            )}
          </nav>
        </article>

        <ChapterRail
          chapters={chapters}
          activeIndex={activeIndex}
          after={afterLinks}
        />
      </div>
    </>
  );
}
