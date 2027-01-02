import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "accessible-interfaces-forms",
  moduleId: "react-fullstack",
  title: "Accessible interfaces and forms",
  summary: "Semantic HTML, labels, keyboard focus, and clear validation messaging.",
  status: "draft",
  reading: `## What this topic covers

Semantic HTML, labels, keyboard focus, and clear validation messaging. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you build accessible web forms and interfaces in React?",
    tips: `- Start with native semantics before ARIA.
- Every input needs a label; errors should be programmatically associated.
- Keyboard users must reach and operate all controls.
- Test with keyboard and an accessibility tree inspection.`,
  },
  followUps: [],
  exercise: `## Exercise

Tab through your form with the keyboard only. Fix any focus traps and missing labels. Ensure errors are announced.`,
  checklist: [
    { id: "c1", label: "Use semantic HTML elements" },
    { id: "c2", label: "Associate labels with controls" },
    { id: "c3", label: "Preserve keyboard focus order" },
    { id: "c4", label: "Announce validation errors" },
  ],
};
