import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "aws-messaging",
  moduleId: "aws-literacy",
  title: "AWS messaging vs queues you know",
  summary: "SQS, SNS, Step Functions \u2014 compared with BullMQ and Postgres SKIP LOCKED queues.",
  status: "draft",
  reading: `## What this topic covers

SQS, SNS, Step Functions — compared with BullMQ and Postgres SKIP LOCKED queues. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do SQS, SNS, and Step Functions compare to application-level queues like BullMQ or a Postgres SKIP LOCKED job table?",
    tips: `- Start from queues you have actually built, then map AWS names onto the same problems.
- SQS ≈ managed queue; SNS ≈ pub/sub; Step Functions ≈ workflow orchestration.
- Call out ops ownership differences (Redis/Postgres you run vs managed AWS).
- Do not invent latency/throughput numbers.`,
  },
  followUps: [],
  exercise: `## Exercise

Make a comparison table: at-least-once, ordering, payload size, ops burden — for BullMQ, SKIP LOCKED, SQS. No invented SLAs.`,
  checklist: [
    { id: "c1", label: "Define SQS/SNS/Step Functions" },
    { id: "c2", label: "Compare honestly to BullMQ and SKIP LOCKED" },
    { id: "c3", label: "Discuss trade-offs without AWS production claims" },
    { id: "c4", label: "Mention LISTEN/NOTIFY only as EduNex fact" },
  ],
};
