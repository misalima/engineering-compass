import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "pg-expand-contract",
  moduleId: "postgres-depth",
  title: "Zero-downtime schema changes",
  summary: "Expand and contract: add compatibly, migrate data, then remove \u2014 never drop what old instances need.",
  status: "draft",
  reading: `## What this topic covers

Expand and contract: add compatibly, migrate data, then remove — never drop what old instances need. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you design and safely apply a database schema change when multiple versions of your application may be running during deployment?",
    tips: `- Explique expand-and-contract: primeiro adicione estruturas compatíveis, depois migre a aplicação e os dados, e só então remova o que ficou antigo.
- Evite renomear ou remover uma coluna de imediato se instâncias antigas ainda a utilizam.
- Faça backfills em lotes, com acompanhamento e possibilidade de retomada, controlando locks, WAL e impacto na replicação.
- Avalie o comportamento de locks de cada alteração e valide migrations geradas pelo ORM. Não presuma que toda alteração de schema é barata.
- CREATE INDEX CONCURRENTLY tem restrições, inclusive não rodar dentro de uma transação explícita; confira como a ferramenta executa migrations.
- Planeje rollback da aplicação e compatibilidade dos dados. Reverter código não desfaz automaticamente uma migração destrutiva.`,
  },
  followUps: [],
  exercise: `## Exercise

Plan an expand-and-contract rename of \`users.name\` → \`users.display_name\` across two app versions. List rollback risks if you drop too early.`,
  checklist: [
    { id: "c1", label: "Explain expand-and-contract phases" },
    { id: "c2", label: "Avoid immediate rename/drop while old instances run" },
    { id: "c3", label: "Batch backfills with lock/WAL awareness" },
    { id: "c4", label: "Know CONCURRENTLY index restrictions" },
  ],
  sourceQuestion: 24,
};
