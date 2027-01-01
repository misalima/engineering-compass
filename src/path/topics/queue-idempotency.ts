import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "queue-idempotency",
  moduleId: "redis-bullmq",
  title: "Idempotency for queued jobs",
  summary: "At-least-once delivery needs deterministic jobIds and DB idempotency keys.",
  status: "draft",
  reading: `## What this topic covers

At-least-once delivery needs deterministic jobIds and DB idempotency keys. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "In an event-driven system with BullMQ or message queues, how do you handle idempotency so duplicate jobs don't corrupt business data?",
    tips: `- Começa cravando a verdade: em sistemas distribuídos, a garantia padrão de filas quase sempre é "at-least-once" (a mensagem vai ser entregue pelo menos uma vez, podendo haver duplicatas em retries de rede).
- Como resolver isso na prática:
  1. No nível da fila: passar um \`jobId\` único determinístico pro BullMQ (por exemplo, \`payment_order_123\`). Se o produtor tentar empurrar o mesmo job duas vezes, o Redis ignora a duplicata.
  2. No nível do worker/banco: usar chave de idempotência no PostgreSQL. Antes de processar uma cobrança ou alteração, você tenta inserir um registro na tabela \`idempotency_keys\` ou usa \`INSERT ... ON CONFLICT DO NOTHING\`. Se já existir, você retorna o resultado anterior sem rodar o efeito colateral de novo.`,
  },
  followUps: [],
  exercise: `## Exercise

Simulate double delivery of the same job. Prove a unique jobId suppresses the duplicate enqueue, and a DB key suppresses a duplicate side effect.`,
  checklist: [
    { id: "c1", label: "State at-least-once as the default" },
    { id: "c2", label: "Use deterministic jobId at the queue" },
    { id: "c3", label: "Use DB idempotency keys for side effects" },
    { id: "c4", label: "Explain both layers together" },
  ],
  sourceQuestion: 9,
};
