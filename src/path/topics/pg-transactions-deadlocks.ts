import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "pg-transactions-deadlocks",
  moduleId: "postgres-depth",
  title: "Multi-table transactions and deadlocks",
  summary: "Keep transactions short, update in deterministic order, understand Read Committed.",
  status: "draft",
  reading: `## What this topic covers

Keep transactions short, update in deterministic order, understand Read Committed. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you design database transactions that touch multiple tables in PostgreSQL, and how do you prevent deadlocks in concurrent scenarios?",
    tips: `- Explica os níveis de isolamento do Postgres (o padrão é \`Read Committed\`).
- O que causa um deadlock: transação A bloqueia a linha 1 e tenta atualizar a linha 2; ao mesmo tempo, transação B bloqueia a linha 2 e tenta atualizar a linha 1. Uma fica esperando a outra pra sempre até o Postgres detectar o deadlock e abortar uma delas com erro.
- A regra de ouro sênior pra evitar deadlocks: **sempre atualizar registros na mesma ordem determinística** em todas as transações da sua aplicação (ex: ordenar por ID antes de fazer o update em lote).
- Outra técnica: manter as transações o mais curtas possível. Nunca fazer chamadas externas de rede, HTTP ou envio de e-mails dentro de um bloco de transação do banco. A transação só abre, roda os SQLs e faz commit imediato.`,
  },
  followUps: [],
  exercise: `## Exercise

Write two concurrent scripts that update the same two rows in opposite order and reproduce a deadlock. Fix by sorting ids before locking.`,
  checklist: [
    { id: "c1", label: "Name Read Committed as the default isolation level" },
    { id: "c2", label: "Explain a classic two-row deadlock" },
    { id: "c3", label: "Update rows in deterministic order" },
    { id: "c4", label: "Keep transactions short \u2014 no network I/O inside" },
  ],
  sourceQuestion: 13,
};
