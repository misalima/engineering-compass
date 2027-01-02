import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "redis-eviction-shared",
  moduleId: "redis-bullmq",
  title: "Redis eviction with cache and queues",
  summary: "Do not let cache eviction policies delete BullMQ structures; prefer separation and noeviction for queues.",
  status: "draft",
  reading: `## What this topic covers

Do not let cache eviction policies delete BullMQ structures; prefer separation and noeviction for queues. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do Redis eviction policies and memory limits affect an application that uses Redis for both caching and BullMQ jobs?",
    tips: `- Diferencie cache descartável de dados da fila: perder uma entrada de cache e perder estruturas de jobs têm consequências diferentes.
- Explique maxmemory e políticas de eviction. Uma política adequada para cache pode remover chaves essenciais ao BullMQ.
- Para a instância que sustenta BullMQ, defenda noeviction e capacidade monitorada. Ao atingir o limite, escritas podem falhar; isso não elimina a necessidade de tratar erros.
- Considere separar cache e filas em instâncias distintas. Bancos lógicos no mesmo Redis não isolam orçamento de memória, eviction ou falhas do processo.
- Monitore memória, crescimento das filas, jobs concluídos/falhos retidos e latência. Configure retenção sem esquecer o impacto na deduplicação por jobId.
- Diferencie eviction de persistência e replicação: uma configuração não substitui a outra.`,
  },
  followUps: [],
  exercise: `## Exercise

List keys BullMQ needs vs keys your cache uses. Write a one-page ops note arguing for two Redis instances at EDGE-scale.`,
  checklist: [
    { id: "c1", label: "Differentiate disposable cache vs queue durability needs" },
    { id: "c2", label: "Explain maxmemory / eviction risk to BullMQ" },
    { id: "c3", label: "Defend noeviction for queue instances" },
    { id: "c4", label: "Prefer separate instances over logical DB isolation" },
  ],
  sourceQuestion: 25,
};
