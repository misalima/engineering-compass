import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "pg-mvcc-vacuum",
  moduleId: "postgres-depth",
  title: "MVCC and vacuum",
  summary: "Row versions enable concurrent reads/writes; vacuum reclaims and protects against wraparound.",
  status: "draft",
  reading: `## What this topic covers

Row versions enable concurrent reads/writes; vacuum reclaims and protects against wraparound. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How does PostgreSQL\u2019s MVCC model affect concurrent reads and writes, and why are vacuum operations important?",
    tips: `- Explique que MVCC permite visões consistentes dos dados por meio de versões de linhas e snapshots, conforme o nível de isolamento.
- Em geral, leituras comuns não bloqueiam escritas nem o contrário, mas isso não elimina locks, conflitos entre escritores ou bloqueios por operações de schema.
- UPDATE e DELETE deixam versões que só podem ser reaproveitadas quando não forem mais necessárias a nenhum snapshot relevante.
- Autovacuum ajuda a recuperar espaço para reutilização e a prevenir problemas de transaction ID wraparound; ANALYZE atualiza estatísticas usadas pelo planejador.
- Transações longas e snapshots antigos podem impedir a limpeza, aumentar bloat e prejudicar desempenho.
- Diferencie VACUUM comum, que normalmente não devolve espaço ao sistema operacional, de VACUUM FULL, que reescreve a tabela e exige bloqueio forte.`,
  },
  followUps: [],
  exercise: `## Exercise

Explain MVCC to a rubber duck using one UPDATE example. Then list what a long \`BEGIN\` that sits idle does to vacuum.`,
  checklist: [
    { id: "c1", label: "Explain snapshots / row versions" },
    { id: "c2", label: "Describe dead tuples after UPDATE/DELETE" },
    { id: "c3", label: "State why autovacuum and ANALYZE matter" },
    { id: "c4", label: "Contrast VACUUM vs VACUUM FULL" },
  ],
  sourceQuestion: 22,
};
