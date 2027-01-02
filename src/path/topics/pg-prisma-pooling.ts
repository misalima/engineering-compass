import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "pg-prisma-pooling",
  moduleId: "postgres-depth",
  title: "Prisma under load and connection pooling",
  summary: "Prisma\u2019s Rust query engine, per-instance pools, PgBouncer, and when $queryRaw wins.",
  status: "draft",
  reading: `## What this topic covers

Prisma’s Rust query engine, per-instance pools, PgBouncer, and when $queryRaw wins. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How does Prisma handle connections and queries under heavy load, and what are its performance limitations compared to raw SQL?",
    tips: `- Demonstre que você conhece a arquitetura interna do Prisma: o Prisma não é apenas um script JS; ele usa uma \`Query Engine\` (escrita em Rust) que roda localmente com a aplicação Node.
- Explica que o Prisma gerencia seu próprio pool de conexões com o Postgres. Se você sobe múltiplas instâncias da sua API em containers, cada instância abre seu pool e facilmente esgota o \`max_connections\` do Postgres se você não limitar a connection string ou não usar um connection pooler como o PgBouncer.
- Comenta os trade-offs do Prisma: o type-safety e a produtividade com migrations são absurdos de bons, mas pra bulk inserts de milhares de linhas ou queries analíticas com múltiplos joins complexos, ele pode alocar muita memória e ser mais lento do que rodar uma query crua otimizada via \`$queryRaw\` ou \`sqlx\` em Go.`,
  },
  followUps: [],
  exercise: `## Exercise

Diagram three API replicas each with connection_limit=10 against Postgres max_connections=30. Propose a safe pooler layout. Rewrite one nested Prisma include as $queryRaw.`,
  checklist: [
    { id: "c1", label: "Describe Prisma Query Engine at a high level" },
    { id: "c2", label: "Explain per-instance pooling risk" },
    { id: "c3", label: "Name PgBouncer / connection limits as mitigations" },
    { id: "c4", label: "Know when raw SQL beats the client API" },
  ],
  sourceQuestion: 7,
};
