"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { ROADMAP_TRACKS, ROADMAP_RELATIONS, LOCATION } from "@/roadmap/plan";
import { checkpointPlacements, CHECKPOINT_BY_ID } from "@/roadmap/checkpoints";
import { CheckpointTrigger } from "./checkpoint-trigger";
import { layoutRoadmap } from "@/roadmap/layout";
import type { RoadmapTopic } from "@/roadmap/model";
import styles from "./roadmap-map.module.css";

type Props = {
  topics: Map<string, RoadmapTopic>;
  tracks: string[];
  selected: string;
  primaryStack: string;
  expanded: string[];
  onExpand: (id: string) => void;
  onSelect: (code: string) => void;
};

export function RoadmapMap({
  topics,
  tracks,
  selected,
  primaryStack,
  expanded,
  onExpand,
  onSelect,
}: Props) {
  const canvas = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  const arrow = useId().replace(/:/g, "");
  const visibleTracks = ROADMAP_TRACKS.filter((t) => tracks.includes(t.id));
  const groups = visibleTracks.flatMap((t) =>
    [...t.groups].sort(
      (a, b) =>
        Number(b.stack === primaryStack) - Number(a.stack === primaryStack),
    ),
  );
  const codes = groups
    .filter((g) => expanded.includes(g.id))
    .flatMap((g) => g.topics.map((t) => t.code));
  const graph = layoutRoadmap(
    codes,
    ROADMAP_RELATIONS,
    width,
    checkpointPlacements(codes, primaryStack),
  );
  const primaryEdges = new Set<string>();
  for (const code of codes) {
    const incoming = graph.edges.filter(
      (e) => e.to === code && e.kind !== "parallel",
    );
    incoming.sort(
      (a, b) =>
        Number(LOCATION.get(b.from)?.trackId === LOCATION.get(code)?.trackId) -
        Number(LOCATION.get(a.from)?.trackId === LOCATION.get(code)?.trackId),
    );
    if (incoming[0]) primaryEdges.add(`${incoming[0].from}:${code}`);
  }
  // Keep the overview readable; selection reveals additional bases without inventing new relationships.
  const shownEdges = graph.edges.filter(
    (e) =>
      e.kind === "parallel" ||
      primaryEdges.has(`${e.from}:${e.to}`) ||
      e.from === selected ||
      e.to === selected,
  );
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const measured = Math.round(entries[0]?.contentRect.width ?? 0);
      if (measured > 0) setWidth(measured);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="min-w-0">
      <div
        ref={canvas}
        className={styles.canvas}
        style={{ height: graph.height }}
        aria-label="Connected study roadmap"
      >
        {codes.length ? (
          <>
            <span className={styles.origin}>Explore parallel routes</span>
            <svg
              data-connections
              aria-hidden="true"
              className={styles.connections}
              viewBox={`0 0 ${graph.width} ${graph.height}`}
              preserveAspectRatio="none"
            >
              <defs>
                <marker
                  id={arrow}
                  markerWidth="9"
                  markerHeight="9"
                  refX="8"
                  refY="4.5"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M 0 0 L 9 4.5 L 0 9 Z" fill="currentColor" />
                </marker>
              </defs>
              {graph.startPaths.map((path, i) => (
                <path key={`start-${i}`} className={styles.path} d={path} />
              ))}
              {graph.checkpoints.map((checkpoint) => (
                <path
                  key={`checkpoint-${checkpoint.code}`}
                  className={`${styles.path} ${styles.parallel}`}
                  d={checkpoint.path}
                />
              ))}
              <g>
                {shownEdges.map((edge, i) => (
                  <path
                    key={`${edge.from}-${edge.to}-${i}`}
                    d={edge.path}
                    markerEnd={
                      edge.kind === "parallel" ? undefined : `url(#${arrow})`
                    }
                    className={`${styles.path} ${edge.kind === "conditional" ? styles.conditional : edge.kind === "parallel" ? styles.parallel : ""} ${edge.from === selected || edge.to === selected ? styles.active : ""}`}
                  />
                ))}
              </g>
            </svg>
            {graph.checkpoints.map((node) => (
              <CheckpointTrigger
                key={node.code}
                checkpoint={CHECKPOINT_BY_ID.get(node.code)!}
                topics={topics}
                className={`${styles.topic} ${styles.checkpoint}`}
                style={{
                  left: `${(100 * node.x) / graph.width}%`,
                  top: node.y,
                  width: `${(100 * node.width) / graph.width}%`,
                  height: node.height,
                }}
              />
            ))}
            {graph.nodes.map((node) => (
              <button
                key={node.code}
                type="button"
                data-topic={node.code}
                aria-pressed={node.code === selected}
                onClick={() => onSelect(node.code)}
                className={styles.topic}
                style={{
                  left: `${(100 * node.x) / graph.width}%`,
                  top: node.y,
                  width: `${(100 * node.width) / graph.width}%`,
                  height: node.height,
                }}
              >
                {topics.get(node.code)!.title}
              </button>
            ))}
          </>
        ) : (
          <p className="py-12 text-center text-sm text-ink-muted">
            Expand a branch below to show its topics on the map.
          </p>
        )}
      </div>
      <details className="border-y border-line py-3">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 text-sm text-ink-secondary [&::-webkit-details-marker]:hidden">
          Branches in this map{" "}
          <span className="flex items-center gap-2 text-xs text-ink-faint">
            {codes.length} topics{" "}
            <ChevronDown aria-hidden="true" className="size-4" />
          </span>
        </summary>
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTracks.map((track) => (
            <section
              key={track.id}
              data-track={track.id}
              aria-label={track.title}
            >
              <h2 className="mb-2 text-xs font-semibold text-ink-muted">
                {track.title}
              </h2>
              <div className="grid gap-1">
                {[...track.groups]
                  .sort(
                    (a, b) =>
                      Number(b.stack === primaryStack) -
                      Number(a.stack === primaryStack),
                  )
                  .map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      aria-expanded={expanded.includes(group.id)}
                      onClick={() => onExpand(group.id)}
                      className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 text-left text-xs text-ink-secondary hover:bg-surface-raised hover:text-accent"
                    >
                      <span>
                        {group.title}
                        {group.stack === primaryStack
                          ? " · Your stack"
                          : group.stack
                            ? " · Alternative"
                            : ""}
                      </span>
                      {expanded.includes(group.id) ? (
                        <Minus
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                      ) : (
                        <Plus
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                      )}
                    </button>
                  ))}
              </div>
            </section>
          ))}
        </div>
      </details>
    </div>
  );
}
