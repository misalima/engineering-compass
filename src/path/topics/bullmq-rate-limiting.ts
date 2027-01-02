import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "bullmq-rate-limiting",
  moduleId: "redis-bullmq",
  title: "Rate-limiting BullMQ workers",
  summary: "Concurrency \u2260 rate. Coordinate limits across workers and honor HTTP 429.",
  status: "draft",
  reading: `## What this topic covers

Concurrency ≠ rate. Coordinate limits across workers and honor HTTP 429. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you control the rate at which BullMQ workers call an external API with strict rate limits, and what would you monitor?",
    tips: `- Diferencie concorrência, número de jobs em execução, de taxa, número de chamadas por intervalo. Reduzir concorrência não garante cumprir uma quota.
- Use os mecanismos de rate limiting disponíveis na versão e edição do BullMQ utilizada, sem assumir suporte automático a limites por cliente.
- Se vários workers compartilham a mesma credencial, o limite precisa ser coordenado entre eles. Um contador apenas em memória local não resolve.
- Trate HTTP 429 e Retry-After quando fornecido, com backoff e jitter adequados. Evite retries imediatos em massa.
- Se um job faz várias chamadas, limitar a quantidade de jobs não equivale necessariamente a limitar as chamadas externas.
- Monitore 429, latência externa, retries, idade dos jobs e backlog. Pense também em justiça entre clientes com quotas diferentes.`,
  },
  followUps: [],
  exercise: `## Exercise

Define a quota of 10 req/s shared by 4 workers. Sketch a Redis-based counter approach and list metrics you would alert on.`,
  checklist: [
    { id: "c1", label: "Separate concurrency from rate" },
    { id: "c2", label: "Coordinate limits across workers" },
    { id: "c3", label: "Honor 429 / Retry-After with backoff" },
    { id: "c4", label: "Monitor 429s, latency, retries, backlog" },
  ],
  sourceQuestion: 26,
};
