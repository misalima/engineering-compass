"use client";

import { useSyncExternalStore } from "react";
import type { RoadmapPreferences } from "@/roadmap/model";
import { LOCATION, ROADMAP_TRACKS } from "@/roadmap/plan";

const KEY = "compass:roadmap:view:v1";
const listeners = new Set<() => void>();
let memory: string | null = null;
function snapshot() {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
function parse(value: string | null): RoadmapPreferences {
  if (!value) return {};
  try {
    const input = JSON.parse(value);
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    const tracks = new Set(ROADMAP_TRACKS.map((t) => t.id));
    const groups = new Set(
      ROADMAP_TRACKS.flatMap((t) => t.groups.map((g) => g.id)),
    );
    return {
      view:
        input.view === "map" || input.view === "list" ? input.view : undefined,
      selected:
        typeof input.selected === "string" && LOCATION.has(input.selected)
          ? input.selected
          : undefined,
      tracks: Array.isArray(input.tracks)
        ? ([
            ...new Set(
              input.tracks.filter(
                (id: unknown) => typeof id === "string" && tracks.has(id),
              ),
            ),
          ].slice(0, 3) as string[])
        : undefined,
      expanded: Array.isArray(input.expanded)
        ? input.expanded.filter(
            (id: unknown) =>
              typeof id === "string" &&
              (LOCATION.has(id) || groups.has(id) || tracks.has(id)),
          )
        : undefined,
    };
  } catch {
    return {};
  }
}
function desktop() {
  return window.matchMedia("(min-width: 768px)").matches;
}
function watchDesktop(listener: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
export function useRoadmapPreferences() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const isDesktop = useSyncExternalStore(watchDesktop, desktop, () => true);
  const preferences = parse(raw);
  function update(patch: RoadmapPreferences) {
    const next = { ...parse(snapshot()), ...patch };
    memory = JSON.stringify(next);
    try {
      window.localStorage.setItem(KEY, memory);
    } catch {
      /* The current page remains usable without storage. */
    }
    listeners.forEach((listener) => listener());
  }
  return {
    preferences,
    update,
    isDesktop,
    defaultView: isDesktop ? ("map" as const) : ("list" as const),
  };
}
