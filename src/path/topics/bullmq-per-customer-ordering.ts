import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "bullmq-per-customer-ordering",
  moduleId: "redis-bullmq",
  title: "Per-customer job ordering",
  summary: "Clarify which \u201corder\u201d you need; partition/serialize by customer; watch failure semantics.",
  status: "draft",
  reading: `## What this topic covers

Clarify which “order” you need; partition/serialize by customer; watch failure semantics. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "If jobs for the same customer must be processed in order, how would you approach that requirement with multiple BullMQ workers?",
    tips: `- Primeiro esclareça a exigência: ordem de entrada, início, conclusão ou aplicação dos efeitos? FIFO de retirada não garante conclusão na mesma ordem com múltiplos workers.
- Considere particionamento por cliente ou serialização por chave, com uma estratégia explícita de distribuição e coordenação. Não afirme que BullMQ garante ordem por cliente automaticamente.
- Explique o que acontece quando um job falha: permitir que o próximo avance pode violar a ordem exigida pelo negócio.
- Use sequência ou versão no banco para validar a aplicação dos eventos e detectar lacunas, duplicatas ou eventos fora de ordem quando necessário.
- Discuta o trade-off entre ordenação estrita e throughput. Um cliente lento não deveria bloquear todos os demais sem necessidade.
- Se usar recursos de grupos, confirme disponibilidade e garantias da versão/edição; não invente APIs ou opções de configuração.`,
  },
  followUps: [],
  exercise: `## Exercise

Write acceptance criteria for “ordered per customer”: start order vs commit order. Design a test with two workers that fails under naive concurrency and passes with per-customer serialization.`,
  checklist: [
    { id: "c1", label: "Clarify which ordering guarantee is required" },
    { id: "c2", label: "Propose partitioning or per-key serialization" },
    { id: "c3", label: "Explain failure/retry impact on order" },
    { id: "c4", label: "Discuss throughput trade-offs across customers" },
  ],
  sourceQuestion: 27,
};
