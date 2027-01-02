import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "react-components-props",
  moduleId: "react-fullstack",
  title: "React components and props",
  summary: "Components as functions of props; composition over inheritance; explicit data flow.",
  status: "draft",
  reading: `## What this topic covers

Components as functions of props; composition over inheritance; explicit data flow. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do React components and props work, and how do you design a small composable UI without over-coupling children to parents?",
    tips: `- Describe one-way data flow: parents pass props down.
- Prefer small presentational components with typed props.
- Use children/composition for layout flexibility.
- Call out when state should be lifted instead of duplicated.`,
  },
  followUps: [],
  exercise: `## Exercise

Split a page into a list container and a pure \`TopicCard\`. Pass only the props the card needs. Avoid reaching into parent state from the child.`,
  checklist: [
    { id: "c1", label: "Explain components as UI functions of props" },
    { id: "c2", label: "Use composition with children when needed" },
    { id: "c3", label: "Keep props explicit and typed" },
    { id: "c4", label: "Avoid prop drilling as the only tool \u2014 know when to lift state" },
  ],
};
