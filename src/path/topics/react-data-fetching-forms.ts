import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "react-data-fetching-forms",
  moduleId: "react-fullstack",
  title: "Data fetching and forms",
  summary: "Handle loading/error/empty states; controlled forms with accessible validation messages.",
  status: "draft",
  reading: `## What this topic covers

Handle loading/error/empty states; controlled forms with accessible validation messages. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you approach data fetching and forms in React, including loading and error states?",
    tips: `- Fetching is UI state — design empty/loading/error, not only success.
- Controlled forms keep values in state (or form libraries) with labels.
- Wire errors to inputs for accessibility.
- In Next, prefer server fetching when possible; hydrate interactions on the client.`,
  },
  followUps: [],
  exercise: `## Exercise

Build a small form with client validation + server error display. Ensure the error message is linked via aria-describedby.`,
  checklist: [
    { id: "c1", label: "Model loading/error/empty/success explicitly" },
    { id: "c2", label: "Build controlled inputs with labels" },
    { id: "c3", label: "Surface validation errors accessibly" },
    { id: "c4", label: "Know client vs server fetch placement in Next" },
  ],
};
