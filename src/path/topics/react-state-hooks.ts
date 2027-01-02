import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "react-state-hooks",
  moduleId: "react-fullstack",
  title: "React state and hooks",
  summary: "useState/useEffect fundamentals with emphasis on effect pitfalls and dependency arrays.",
  status: "draft",
  reading: `## What this topic covers

useState/useEffect fundamentals with emphasis on effect pitfalls and dependency arrays. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do React state and effects work, and what useEffect pitfalls would you call out in an interview?",
    tips: `- State updates schedule re-renders; effects run after paint for synchronization.
- Pitfalls: missing deps, stale closures, no cleanup, racing fetches.
- Prefer deriving state when possible instead of mirroring props into state.
- Know when an effect is the wrong tool (pure calculation during render).`,
  },
  followUps: [],
  exercise: `## Exercise

Reproduce a stale closure bug with an interval. Fix it. Then fix a fetch race when \`id\` changes quickly.`,
  checklist: [
    { id: "c1", label: "Explain useState and re-renders" },
    { id: "c2", label: "List common useEffect pitfalls" },
    { id: "c3", label: "Write cleanup for subscriptions/fetches" },
    { id: "c4", label: "Get dependency arrays right without disabling the lint rule casually" },
  ],
};
