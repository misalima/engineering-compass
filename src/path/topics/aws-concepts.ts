import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "aws-concepts",
  moduleId: "aws-literacy",
  title: "AWS concepts for interviews",
  summary: "Lock-in, cost awareness, servers vs serverless, and Infrastructure as Code by name.",
  status: "draft",
  reading: `## What this topic covers

Lock-in, cost awareness, servers vs serverless, and Infrastructure as Code by name. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you reason about AWS lock-in, cost, servers versus serverless, and Infrastructure as Code in an interview?",
    tips: `- Show judgment frameworks, not memorized service trivia alone.
- Be explicit about what you have run (Docker, Postgres, Redis) versus AWS-managed equivalents.
- IaC matters for reviewability and repeatability — name tools without overclaiming.
- Prefer honest “here’s how I’d learn/operate” over invented production stories.`,
  },
  followUps: [],
  exercise: `## Exercise

Argue for containers+Postgres portability vs a Lambda+DynamoDB design for a Nest-like API — purely on trade-offs, no fake experience.`,
  checklist: [
    { id: "c1", label: "Discuss servers vs serverless trade-offs" },
    { id: "c2", label: "Name major cost drivers conceptually" },
    { id: "c3", label: "Explain lock-in vs portability" },
    { id: "c4", label: "Name IaC tools and why they matter" },
  ],
};
