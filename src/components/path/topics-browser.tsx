"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { topicHref } from "@/path/catalog";
import { PATH_STATUS_LABEL, type PathTopicStatus } from "@/path/types";

type TopicRow = {
  id: string;
  index: number;
  title: string;
  status: PathTopicStatus;
};

type ModuleGroup = {
  id: string;
  moduleNumber: number;
  title: string;
  progress: { mastered: number; total: number };
  topics: TopicRow[];
};

type Filter = "all" | PathTopicStatus;

export function TopicsBrowser({
  modules,
  currentTopicId,
}: {
  modules: ModuleGroup[];
  currentTopicId: string | null;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(() => {
    const all = modules.flatMap((m) => m.topics);
    return {
      all: all.length,
      studying: all.filter((t) => t.status === "studying").length,
      mastered: all.filter((t) => t.status === "mastered").length,
      not_started: all.filter((t) => t.status === "not_started").length,
    };
  }, [modules]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return modules
      .map((module) => ({
        ...module,
        topics: module.topics.filter((topic) => {
          if (filter !== "all" && topic.status !== filter) return false;
          if (!q) return true;
          return topic.title.toLowerCase().includes(q);
        }),
      }))
      .filter((module) => module.topics.length > 0);
  }, [modules, query, filter]);

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "All", count: counts.all },
    { id: "studying", label: "Studying", count: counts.studying },
    { id: "mastered", label: "Mastered", count: counts.mastered },
    { id: "not_started", label: "Not started", count: counts.not_started },
  ];

  return (
    <>
      <div className="tools">
        <label className="search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-4.2-4.2" />
          </svg>
          <input
            type="search"
            placeholder="Search topics…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search topics"
          />
        </label>
        <div className="chips" role="group" aria-label="Filter topics">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className="chip"
              aria-pressed={filter === chip.id}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label} {chip.count}
            </button>
          ))}
        </div>
      </div>

      {filtered.map((module) => (
        <section key={module.id} className="group">
          <div className="group-h">
            <span className="num">{module.moduleNumber}</span>
            <h2>{module.title}</h2>
            <span className="prog">
              {module.progress.mastered}/{module.progress.total}
            </span>
          </div>
          <ol className="rows">
            {module.topics.map((topic) => {
              const current = currentTopicId === topic.id;
              const done = topic.status === "mastered";
              return (
                <li
                  key={topic.id}
                  className={done ? "done" : current ? "current" : undefined}
                >
                  <Link href={topicHref(topic.id)}>
                    <span className="n">{topic.index}</span>
                    <span className="t">{topic.title}</span>
                    <span
                      className={
                        topic.status === "studying"
                          ? "st studying"
                          : topic.status === "mastered"
                            ? "st done"
                            : "st"
                      }
                    >
                      {PATH_STATUS_LABEL[topic.status]}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}
