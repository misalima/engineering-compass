import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "pg-slow-query-explain",
  moduleId: "postgres-depth",
  title: "Slow query diagnosis with EXPLAIN ANALYZE",
  summary: "Capture the real SQL, EXPLAIN (ANALYZE, BUFFERS), fix indexes and N+1 carefully.",
  status: "draft",
  reading: `## What this topic covers

Capture the real SQL, EXPLAIN (ANALYZE, BUFFERS), fix indexes and N+1 carefully. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "A query in PostgreSQL using Prisma or GORM is causing high CPU usage and slow responses in production. Walk me through how you diagnose and fix it.",
    tips: `- Aqui é o teste de fogo de banco avançado. Não diz que "apenas colocaria índice".
- Passo 1: Capturar a query real que o ORM gerou (ativando log de queries no Prisma/GORM ou pegando no \`pg_stat_statements\` do Postgres).
- Passo 2: Rodar \`EXPLAIN (ANALYZE, BUFFERS)\` na query direto no banco. Explica que o \`ANALYZE\` executa a query de verdade e mostra o tempo real vs estimado, e o \`BUFFERS\` mostra se os dados vieram da memória cache (shared hit) ou do disco (read).
- Passo 3: Procurar por \`Seq Scan\` em tabelas grandes (varredura completa) quando deveria ser \`Index Scan\` ou \`Bitmap Index Scan\`.
- Passo 4: Se faltar índice, analisar as colunas do \`WHERE\` e do \`ORDER BY\` (índice composto na ordem certa). E lembrar de criar o índice com \`CREATE INDEX CONCURRENTLY\` pra não travar a tabela em produção.
- Passo 5: Se o ORM estiver fazendo join bizarro ou problema de N+1 (comum em Prisma com \`include\` aninhado), você reescreve a query na mão ou usa batching.`,
  },
  followUps: [],
  exercise: `## Exercise

Enable Prisma query logging on a Nest service, pick a slow list endpoint, run EXPLAIN (ANALYZE, BUFFERS), and write down: Seq Scan vs Index Scan, shared hits vs reads, and one concrete fix.`,
  checklist: [
    { id: "c1", label: "Capture ORM SQL or pg_stat_statements" },
    { id: "c2", label: "Read EXPLAIN (ANALYZE, BUFFERS)" },
    { id: "c3", label: "Spot Seq Scan on large tables" },
    { id: "c4", label: "Design a composite index for WHERE/ORDER BY" },
    { id: "c5", label: "Mention CREATE INDEX CONCURRENTLY and N+1/batching" },
  ],
  sourceQuestion: 6,
};
