import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "aws-compute",
  moduleId: "aws-literacy",
  title: "AWS compute vocabulary",
  summary: "EC2, ECS, Fargate, Elastic Beanstalk, and Lambda \u2014 what problem each solves.",
  status: "draft",
  reading: `## What this topic covers

EC2, ECS, Fargate, Elastic Beanstalk, and Lambda — what problem each solves. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you explain the main AWS compute options (EC2, ECS, Fargate, Elastic Beanstalk, Lambda) and when each is a fit?",
    tips: `- Map each service to “who manages the servers” and “how the app is packaged.”
- Contrast long-running APIs/workers with short event-driven functions.
- Mention operational trade-offs (control vs convenience) without inventing personal production experience.
- Tie container workers to something you do know (Dockerized Nest/Go) as analogy, not as AWS proof.`,
  },
  followUps: [],
  exercise: `## Exercise

For a Nest API and a BullMQ worker, say which compute options are plausible and which fit poorly (and why), without claiming you ran them in production.`,
  checklist: [
    { id: "c1", label: "Define EC2 vs ECS vs Fargate" },
    { id: "c2", label: "Explain Beanstalk\u2019s role" },
    { id: "c3", label: "State Lambda\u2019s model and limits at a high level" },
    { id: "c4", label: "Keep the answer vocabulary-only" },
  ],
};
