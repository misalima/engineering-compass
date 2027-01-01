import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "aws-supporting-services",
  moduleId: "aws-literacy",
  title: "AWS supporting services",
  summary: "CloudWatch, Secrets Manager, CloudFront, Amplify, Route 53, and IAM at vocabulary level.",
  status: "draft",
  reading: `## What this topic covers

CloudWatch, Secrets Manager, CloudFront, Amplify, Route 53, and IAM at vocabulary level. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "Which supporting AWS services commonly appear next to an application, and what problem does each one name?",
    tips: `- IAM is the permission plane — expect questions even in app interviews.
- Group services: identity/secrets, observability, DNS/CDN, frontend hosting.
- Connect CloudWatch conceptually to structured logging you already practice.
- Keep the tone to literacy, not war stories you do not have.`,
  },
  followUps: [],
  exercise: `## Exercise

For a Next.js frontend + Nest API diagram, place where IAM, secrets, DNS, CDN, and logs typically appear — as a vocabulary exercise.`,
  checklist: [
    { id: "c1", label: "Explain IAM\u2019s centrality" },
    { id: "c2", label: "Place secrets, logs, DNS, CDN in an architecture sketch" },
    { id: "c3", label: "Know Amplify at a high level" },
    { id: "c4", label: "Stay honest about lack of AWS production ops" },
  ],
};
