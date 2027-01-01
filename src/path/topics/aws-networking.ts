import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "aws-networking",
  moduleId: "aws-literacy",
  title: "AWS networking vocabulary",
  summary: "ALB for HTTP load balancing; API Gateway for managed HTTP APIs to backends/Lambda.",
  status: "draft",
  reading: `## What this topic covers

ALB for HTTP load balancing; API Gateway for managed HTTP APIs to backends/Lambda. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "What problems do Application Load Balancer and API Gateway solve, and how would you choose between them in an interview discussion?",
    tips: `- ALB: distribute HTTP traffic to compute targets.
- API Gateway: managed API edge features in front of services/functions.
- Choose based on product needs (containers vs functions, API management features), not buzzwords.
- Be explicit that this is conceptual literacy if you lack AWS production time.`,
  },
  followUps: [],
  exercise: `## Exercise

Sketch two architectures on a whiteboard: (1) ALB → ECS service for a Nest API, (2) API Gateway → Lambda. List one reason to pick each.`,
  checklist: [
    { id: "c1", label: "Explain ALB\u2019s role" },
    { id: "c2", label: "Explain API Gateway\u2019s role" },
    { id: "c3", label: "Compare them without overclaiming experience" },
    { id: "c4", label: "Relate to HTTP APIs you already build" },
  ],
};
