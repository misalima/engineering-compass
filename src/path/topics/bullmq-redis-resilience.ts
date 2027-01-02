import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "bullmq-redis-resilience",
  moduleId: "redis-bullmq",
  title: "BullMQ on Redis and worker crashes",
  summary: "Redis data structures + Lua, active locks, stalled jobs, attempts and backoff.",
  status: "draft",
  reading: `## What this topic covers

Redis data structures + Lua, active locks, stalled jobs, attempts and backoff. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How does BullMQ use Redis under the hood, and how do you ensure that background jobs are not lost if a worker crashes?",
    tips: `- Mostra o fundamento: o BullMQ usa estruturas de dados do Redis (como Streams, Hashes, e Sorted Sets \`zset\`) e scripts em Lua pra garantir que operações de fila sejam atômicas (ou seja, duas instâncias não pegam o mesmo job ao mesmo tempo).
- Resiliência contra queda do worker: quando um worker pega um job, o BullMQ move o job pro estado \`active\` e mantém uma contagem de "heartbeat" (lock token com tempo de vida). Se o worker morrer de repente (crash/OOM), o lock expira (stalled job) e outro worker puxa o job de volta pra reprocessar.
- Configurações essenciais que você defende: definir \`attempts\` (número de retentativas) e \`backoff\` (exponencial, pra não martelar o serviço de destino se ele tiver caído) e tratar jobs que falham definitivamente jogando pra eventos de falha / dead-letter pattern.`,
  },
  followUps: [],
  exercise: `## Exercise

Start a worker that crashes mid-job (process.exit). Observe the job become stalled and retried. Document attempts/backoff settings you would defend.`,
  checklist: [
    { id: "c1", label: "Name Redis structures/Lua role at a high level" },
    { id: "c2", label: "Explain active lock + stalled recovery" },
    { id: "c3", label: "Configure attempts and exponential backoff" },
    { id: "c4", label: "Describe failure/dead-letter handling" },
  ],
  sourceQuestion: 8,
};
