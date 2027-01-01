import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "client-state-api-rendering",
  moduleId: "react-fullstack",
  title: "Client state, API calls and rendering",
  summary: "Component boundaries, local vs remote state, and diagnosing network UI issues.",
  status: "draft",
  reading: `## What this topic covers

Component boundaries, local vs remote state, and diagnosing network UI issues. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you manage client state alongside API data and rendering concerns in a React app?",
    tips: `- UI state (filters, modals) vs server state (fetched entities).
- Derive view models during render when possible.
- Surface network failures explicitly.
- Know DevTools network + React diagnostics basics.`,
  },
  followUps: [],
  exercise: `## Exercise

Add a filter box to a fetched list without copying the list into editable state. Use network panel to confirm a failed request shows an error UI.`,
  checklist: [
    { id: "c1", label: "Separate UI state from server data" },
    { id: "c2", label: "Define component boundaries clearly" },
    { id: "c3", label: "Handle API loading/error in the UI" },
    { id: "c4", label: "Use browser network tools to diagnose" },
  ],
};
