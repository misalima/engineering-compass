import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "react-rendering-keys-memo",
  moduleId: "react-fullstack",
  title: "Rendering, keys and memoization",
  summary: "Reconciliation, stable keys, and when memo/useMemo/useCallback actually help.",
  status: "draft",
  reading: `## What this topic covers

Reconciliation, stable keys, and when memo/useMemo/useCallback actually help. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How does React rendering and reconciliation work, and when do keys and memoization matter?",
    tips: `- Keys identify children across renders — use stable ids.
- Memoization skips work when props are unchanged; it is not free.
- Prefer fixing unnecessary state and structure before micro-memoizing.
- Mention profiling instead of guesswork.`,
  },
  followUps: [],
  exercise: `## Exercise

Break a list by using index keys while sorting. Observe input state jumping. Fix with stable ids. Profile before/after adding React.memo to a heavy row.`,
  checklist: [
    { id: "c1", label: "Explain reconciliation at a high level" },
    { id: "c2", label: "Use stable keys" },
    { id: "c3", label: "Know when memoization helps vs harms clarity" },
    { id: "c4", label: "Avoid default useMemo/useCallback spam" },
  ],
};
