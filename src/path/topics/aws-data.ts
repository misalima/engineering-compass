import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "aws-data",
  moduleId: "aws-literacy",
  title: "AWS data services vocabulary",
  summary: "S3 object storage, RDS managed relational DBs, DynamoDB managed key-value/document.",
  status: "draft",
  reading: `## What this topic covers

S3 object storage, RDS managed relational DBs, DynamoDB managed key-value/document. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do S3, RDS, and DynamoDB differ, and how would you talk about them given strong PostgreSQL experience but no AWS production experience?",
    tips: `- Separate object storage, managed SQL, and managed NoSQL.
- Lean on real Postgres expertise when discussing RDS.
- For DynamoDB, talk access patterns and keys, not SQL habits.
- State clearly what you have vs have not run in production.`,
  },
  followUps: [],
  exercise: `## Exercise

For EduNex uploads, Memora embeddings metadata, and relational enrollments, say which AWS data service is the usual interview answer — and what you would still host as Postgres.`,
  checklist: [
    { id: "c1", label: "Define S3/RDS/DynamoDB in one sentence each" },
    { id: "c2", label: "Relate RDS to PostgreSQL knowledge" },
    { id: "c3", label: "Avoid implying DynamoDB is \u201cjust hosted Postgres\u201d" },
    { id: "c4", label: "Keep claims vocabulary-only" },
  ],
};
