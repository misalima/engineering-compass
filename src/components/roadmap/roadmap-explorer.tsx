"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  GitBranch,
  List,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import { DomainBadge } from "@/components/growth/domain-badge";
import { SubtopicChecklist } from "@/components/growth/subtopic-checklist";
import { ROADMAP_TRACKS, ROADMAP_RELATIONS, LOCATION } from "@/roadmap/plan";
import type { RoadmapTopic, Completion } from "@/roadmap/model";
import { topicHref } from "@/growth/links";
import { checkpointPlacements, CHECKPOINT_BY_ID } from "@/roadmap/checkpoints";
import { CheckpointTrigger } from "./checkpoint-trigger";
import { RoadmapMap } from "./roadmap-map";
import { useRoadmapPreferences } from "./preferences";

export function RoadmapExplorer({
  topics,
  completions,
  primaryStack,
  focusCode,
}: {
  topics: RoadmapTopic[];
  completions: Completion[];
  primaryStack: string;
  focusCode: string | null;
}) {
  const { preferences, update, defaultView, isDesktop } =
    useRoadmapPreferences();
  const byCode = useMemo(
    () => new Map(topics.map((t) => [t.code, t])),
    [topics],
  );
  const checkpoints = checkpointPlacements(
    topics.map((t) => t.code),
    primaryStack,
  );
  const dates = useMemo(
    () => new Map(completions.map((c) => [c.subtopicCode, c.studiedOn])),
    [completions],
  );
  const selected = preferences.selected ?? focusCode ?? topics[0].code;
  const topic = byCode.get(selected)!;
  const location = LOCATION.get(selected)!;
  const view = preferences.view ?? defaultView;
  const tracks = preferences.tracks?.length
    ? preferences.tracks
    : ["programming", "web", "data"];
  const expanded = preferences.expanded ?? [
    "programming",
    "web",
    "data",
    location.trackId === "programming"
      ? location.groupId
      : ROADMAP_TRACKS[0].groups.find((g) => g.stack === primaryStack)!.id,
    "web-0",
    "data-0",
    location.trackId,
    location.groupId,
  ];
  const visibleTracks = isDesktop
    ? tracks
    : [tracks.includes(location.trackId) ? location.trackId : tracks[0]];
  const studied = (t: RoadmapTopic) =>
    t.subtopics.filter((s) => dates.has(s.code)).length;
  function toggle(id: string) {
    update({
      expanded: expanded.includes(id)
        ? expanded.filter((item) => item !== id)
        : [...expanded, id],
    });
  }
  function select(code: string) {
    const target = LOCATION.get(code)!;
    update({
      selected: code,
      tracks: tracks.includes(target.trackId)
        ? tracks
        : [...tracks.slice(-2), target.trackId],
      expanded: [
        ...new Set([...expanded, target.trackId, target.groupId, code]),
      ],
    });
  }
  function chooseTrack(id: string) {
    if (!isDesktop) {
      const track = ROADMAP_TRACKS.find((t) => t.id === id)!;
      const first = track.groups.find(
        (g) => !g.stack || g.stack === primaryStack,
      )!.topics[0].code;
      update({
        tracks: [id],
        selected: first,
        expanded: [...new Set([...expanded, LOCATION.get(first)!.groupId])],
      });
      return;
    }
    const next = tracks.includes(id)
      ? tracks.filter((t) => t !== id)
      : [...tracks.slice(-2), id];
    if (!next.length) return;
    const currentTrack = !tracks.includes(id)
      ? id
      : next.includes(location.trackId)
        ? location.trackId
        : next[0];
    const first = ROADMAP_TRACKS.find(
      (t) => t.id === currentTrack,
    )!.groups.find((g) => !g.stack || g.stack === primaryStack)!.topics[0].code;
    update({
      tracks: next,
      selected: currentTrack === location.trackId ? selected : first,
      expanded: [...new Set([...expanded, LOCATION.get(first)!.groupId])],
    });
  }
  function context(t: RoadmapTopic) {
    const relations = ROADMAP_RELATIONS.filter(
      (r) => r.to === t.code || (r.kind === "parallel" && r.from === t.code),
    );
    return (
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DomainBadge domainCode={t.domainCode} title={t.domainTitle} />
          <span className="text-xs tabular-nums text-ink-secondary">
            {studied(t)}/{t.subtopics.length} subtopics studied ·{" "}
            {t.independent}/{t.abilities} capabilities independent
          </span>
        </div>
        <p className="text-sm leading-relaxed text-ink-secondary">{t.scope}</p>
        <p className="text-xs text-ink-muted">
          {t.code === focusCode
            ? "Recommended focus for your current career path."
            : t.inTarget
              ? "Included in your current milestone."
              : "Available to explore beyond your current milestone or primary stack."}{" "}
          {studied(t) === t.subtopics.length && t.independent < t.abilities
            ? "Study coverage is complete. Apply or assess this knowledge when you feel ready."
            : "Study records do not automatically change practical ability."}
        </p>
        {relations.length ? (
          <div>
            <h3 className="mb-3 text-sm font-semibold">
              Useful bases & parallel topics
            </h3>
            <ul className="grid gap-3">
              {relations.map((relation, i) => {
                const relatedCode =
                  relation.from === t.code ? relation.to : relation.from;
                const related = byCode.get(relatedCode)!;
                return (
                  <li
                    key={`${relatedCode}-${i}`}
                    className="border-l-2 border-line-strong pl-3"
                  >
                    <p className="mb-1 text-xs text-ink-faint">
                      {relation.kind === "parallel"
                        ? "Can accompany"
                        : relation.kind === "conditional"
                          ? "For the relevant part"
                          : "Entry knowledge"}
                    </p>
                    <button
                      type="button"
                      onClick={() => select(relatedCode)}
                      className="min-h-9 cursor-pointer text-left text-sm font-medium text-accent hover:underline"
                    >
                      {related.title}
                    </button>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      {relation.note}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">
            Start with the introductory subtopics. No completed Compass
            checklist is required to explore this topic.
          </p>
        )}
        <Link
          href={topicHref(t.code)}
          className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-semibold text-accent hover:underline"
        >
          Open topic <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    );
  }
  return (
    <div className="grid min-w-0 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm text-ink-muted">
          Tracks can advance in parallel. Follow the connected paths and select
          a topic to see its context.
        </p>
        <div
          role="group"
          aria-label="Roadmap view"
          className="flex shrink-0 rounded-[var(--radius-sm)] border border-line bg-surface-panel p-1"
        >
          {(["map", "list"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={view === mode}
              onClick={() => update({ view: mode, selected, tracks, expanded })}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-4 text-sm transition-colors ${view === mode ? "bg-surface-active font-semibold text-accent" : "text-ink-muted hover:bg-surface-raised hover:text-ink"}`}
            >
              {mode === "map" ? (
                <GitBranch aria-hidden="true" className="size-4" />
              ) : (
                <List aria-hidden="true" className="size-4" />
              )}
              {mode === "map" ? "Roadmap" : "List"}
            </button>
          ))}
        </div>
      </div>
      {view === "map" ? (
        <>
          <fieldset className="min-w-0">
            <legend className="mb-3 text-xs text-ink-secondary">
              {isDesktop
                ? "Tracks to compare · up to three shown"
                : "Track in focus"}
            </legend>
            <div className="flex flex-wrap gap-2">
              {ROADMAP_TRACKS.map((track) => {
                const active = visibleTracks.includes(track.id);
                return (
                  <button
                    key={track.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => chooseTrack(track.id)}
                    className={`min-h-10 cursor-pointer rounded-full border px-3 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${active ? "border-accent bg-surface-active text-accent" : "border-line text-ink-secondary hover:border-accent hover:text-accent"}`}
                  >
                    {track.title}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <RoadmapMap
            topics={byCode}
            tracks={visibleTracks}
            selected={selected}
            primaryStack={primaryStack}
            expanded={expanded}
            onExpand={toggle}
            onSelect={select}
          />
          <p className="text-xs leading-relaxed text-ink-muted">
            Solid paths: entry knowledge. Dashed paths: a base for a specific
            part. Dotted branches: topics that can accompany each other. These
            paths guide study; they do not lock topics.
          </p>
          <section
            aria-labelledby="roadmap-selected-title"
            className="grid min-w-0 gap-4 border-t-2 border-accent pt-6"
          >
            <h2
              id="roadmap-selected-title"
              className="font-display text-lg font-semibold"
            >
              {topic.title}
            </h2>
            {context(topic)}
          </section>
        </>
      ) : (
        <div className="divide-y divide-line">
          {ROADMAP_TRACKS.map((track) => {
            const open = expanded.includes(track.id);
            return (
              <section key={track.id} className="py-5 first:pt-0">
                <h2>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggle(track.id)}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 text-left font-display text-lg font-semibold hover:text-accent"
                  >
                    {track.title}
                    <span className="flex items-center gap-3 text-xs font-normal text-ink-muted">
                      {track.groups.reduce((n, g) => n + g.topics.length, 0)}{" "}
                      topics
                      {open ? (
                        <ChevronDown aria-hidden="true" className="size-4" />
                      ) : (
                        <ChevronRight aria-hidden="true" className="size-4" />
                      )}
                    </span>
                  </button>
                </h2>
                {open ? (
                  <div className="mt-4 grid gap-6">
                    {[...track.groups]
                      .sort(
                        (a, b) =>
                          Number(b.stack === primaryStack) -
                          Number(a.stack === primaryStack),
                      )
                      .map((group) => (
                        <section key={group.id} aria-label={group.title}>
                          <h3 className="mb-2 text-xs font-semibold text-ink-faint">
                            {group.title}
                            {group.stack === primaryStack
                              ? " · Your stack"
                              : group.stack
                                ? " · Alternative language"
                                : ""}
                          </h3>
                          <ol className="divide-y divide-line">
                            {group.topics.map((entry) => {
                              const item = byCode.get(entry.code)!;
                              const itemOpen = expanded.includes(item.code);
                              const count = studied(item);
                              return (
                                <li key={item.code} className="py-2">
                                  <button
                                    type="button"
                                    aria-expanded={itemOpen}
                                    onClick={() => {
                                      if (itemOpen) toggle(item.code);
                                      else select(item.code);
                                    }}
                                    className={`grid min-h-16 w-full cursor-pointer gap-3 rounded-[var(--radius-sm)] px-3 py-3 text-left transition-colors hover:bg-surface-raised sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${selected === item.code ? "bg-surface-active" : ""}`}
                                  >
                                    <span className="min-w-0">
                                      <span className="block text-sm font-semibold">
                                        {item.title}
                                      </span>
                                      <span className="mt-2 flex flex-wrap items-center gap-2">
                                        <DomainBadge
                                          domainCode={item.domainCode}
                                          title={item.domainTitle}
                                        />
                                        <span className="text-xs text-ink-muted">
                                          {item.code === focusCode
                                            ? "Recommended focus"
                                            : count === item.subtopics.length
                                              ? "Checklist studied"
                                              : count
                                                ? "Studying"
                                                : "No subtopics checked"}
                                        </span>
                                      </span>
                                    </span>
                                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-ink-secondary">
                                      <span>
                                        {count}/{item.subtopics.length} studied
                                      </span>
                                      <span>
                                        {item.independent}/{item.abilities}{" "}
                                        independent
                                      </span>
                                      {itemOpen ? (
                                        <ChevronDown
                                          aria-hidden="true"
                                          className="size-4"
                                        />
                                      ) : (
                                        <ChevronRight
                                          aria-hidden="true"
                                          className="size-4"
                                        />
                                      )}
                                    </span>
                                  </button>
                                  {itemOpen ? (
                                    <div className="grid gap-6 px-3 pb-5 pt-4 sm:px-5">
                                      {context(item)}
                                      <SubtopicChecklist
                                        topicCode={item.code}
                                        subtopics={item.subtopics}
                                        completions={completions.filter((c) =>
                                          item.subtopics.some(
                                            (s) => s.code === c.subtopicCode,
                                          ),
                                        )}
                                      />
                                    </div>
                                  ) : null}
                                  {checkpoints
                                    .filter((c) => c.anchor === item.code)
                                    .map((placement) => (
                                      <div
                                        key={placement.id}
                                        className="border-l-2 border-dashed border-line-strong py-4 pl-4"
                                      >
                                        <p className="mb-2 text-xs text-ink-muted">
                                          Optional · Build & explain
                                        </p>
                                        <CheckpointTrigger
                                          checkpoint={
                                            CHECKPOINT_BY_ID.get(placement.id)!
                                          }
                                          topics={byCode}
                                        />
                                      </div>
                                    ))}
                                </li>
                              );
                            })}
                          </ol>
                        </section>
                      ))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
