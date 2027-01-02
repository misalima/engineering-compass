import type { PathModule } from "./types";

/** Ordered study path. Topic ids must match files under `src/path/topics/`. */
export const PATH_MODULES: PathModule[] = [
  {
    id: "go-interviews",
    title: "Go for interviews",
    summary:
      "Concurrency, errors, HTTP clients, memory, and Postgres access patterns you will defend in Go interviews.",
    topicIds: [
      "go-safe-concurrency",
      "go-concurrency-parallelism-gmp",
      "go-errors-across-layers",
      "go-http-client",
      "go-memory-pprof",
      "go-gorm-sqlx-pool-tx",
    ],
  },
  {
    id: "node-nestjs",
    title: "Node & NestJS internals",
    summary:
      "Event loop limits, dependency injection scopes, the Nest request pipeline, validation, and Express vs Fastify.",
    topicIds: [
      "node-event-loop",
      "nestjs-di-scopes-lifecycle",
      "nestjs-request-pipeline",
      "nestjs-dto-validation",
      "nestjs-express-vs-fastify",
    ],
  },
  {
    id: "postgres-depth",
    title: "PostgreSQL in depth",
    summary:
      "Slow-query diagnosis, Prisma under load, transactions, MVCC, pagination, and expand-and-contract migrations.",
    topicIds: [
      "pg-slow-query-explain",
      "pg-prisma-pooling",
      "pg-transactions-deadlocks",
      "pg-mvcc-vacuum",
      "pg-offset-vs-cursor",
      "pg-expand-contract",
    ],
  },
  {
    id: "redis-bullmq",
    title: "Redis, BullMQ & caching",
    summary:
      "How BullMQ uses Redis, idempotency, cache stampede, shared-memory risks, rate limits, and per-customer ordering.",
    topicIds: [
      "bullmq-redis-resilience",
      "queue-idempotency",
      "redis-cache-aside-stampede",
      "redis-eviction-shared",
      "bullmq-rate-limiting",
      "bullmq-per-customer-ordering",
    ],
  },
  {
    id: "architecture-security",
    title: "Architecture, security & testing",
    summary:
      "Hexagonal ports and adapters, org authz, tenant isolation, and how to test each layer.",
    topicIds: [
      "hexagonal-ports-adapters",
      "authn-authz-org",
      "tenant-isolation",
      "hexagonal-testing",
    ],
  },
  {
    id: "production-storytelling",
    title: "Production, debugging & storytelling",
    summary:
      "The app–infra boundary, latency investigations that still return 200, and honest STAR trade-off stories.",
    topicIds: [
      "app-infra-boundary",
      "latency-still-200",
      "star-tradeoff-story",
    ],
  },
  {
    id: "aws-literacy",
    title: "AWS literacy",
    summary:
      "Interview vocabulary for compute, networking, data, messaging, and supporting services.",
    note:
      "This module is for explaining concepts in interviews. It is not a claim of AWS production experience. Source framing: “O básico que você precisa saber de AWS” by Augusto Galego.",
    topicIds: [
      "aws-compute",
      "aws-networking",
      "aws-data",
      "aws-messaging",
      "aws-supporting-services",
      "aws-concepts",
    ],
  },
  {
    id: "react-fullstack",
    title: "React & full stack",
    summary:
      "Real React fundamentals, Next.js App Router basics, and the frontend literacy topics worth keeping from the compass.",
    topicIds: [
      "react-components-props",
      "react-state-hooks",
      "react-rendering-keys-memo",
      "react-data-fetching-forms",
      "next-app-router-basics",
      "accessible-interfaces-forms",
      "client-state-api-rendering",
      "cookies-cors-http-caching",
    ],
  },
];
