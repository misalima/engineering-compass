import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "next-app-router-basics",
  moduleId: "react-fullstack",
  title: "Next.js App Router basics",
  summary: "Server Components by default, Client Components when you need browser APIs or state.",
  status: "draft",
  reading: `## What this topic covers

Server Components by default, Client Components when you need browser APIs or state. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do Server Components and Client Components differ in the Next.js App Router, and how do you decide which to use?",
    tips: `- Server Components: run on the server, can access data directly, no hooks/browser APIs.
- Client Components: interactivity, state, effects.
- Push data fetching up to the server when possible.
- Use client components as boundaries around interactive widgets.`,
  },
  followUps: [],
  exercise: `## Exercise

Take a page that fetches in useEffect and move the fetch to a Server Component. Leave a client button for a mutation.`,
  checklist: [
    { id: "c1", label: "State Server Components are the default" },
    { id: "c2", label: "Know when to mark Client Components" },
    { id: "c3", label: "Describe data fetching on the server" },
    { id: "c4", label: "Keep client islands small" },
  ],
};
