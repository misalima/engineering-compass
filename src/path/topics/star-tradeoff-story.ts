import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "star-tradeoff-story",
  moduleId: "production-storytelling",
  title: "Technical trade-off stories (STAR)",
  summary: "Tell real STAR stories only. Never invent metrics or outcomes.",
  status: "draft",
  reading: `## What this topic covers

Tell real STAR stories only. Never invent metrics or outcomes. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "Tell me about a challenging technical trade-off you had to make in a recent Go or TypeScript backend project. Why did you choose that path, and what was the outcome?",
    tips: `- Essa é comportamental-técnica (formato STAR: Situação, Tarefa, Ação, Resultado).
- Escolhe um caso real: por exemplo, ter migrado um endpoint crítico de NestJS/Prisma para uma rotina em Go com \`sqlx\` por questões de CPU/memória; ou ter tirado um processamento síncrono do controller do Nest e colocado no BullMQ com Redis pra evitar timeout de HTTP.
- Fala dos trade-offs honestos: "A solução síncrona era mais fácil de manter, mas não escalava. A solução com fila aumentou a complexidade porque tivemos que lidar com consistência eventual e idempotência, mas reduziu o tempo de resposta do cliente de 4s para 150ms".
- Mostra que você mede resultados e entende os prós e contras das tecnologias que você escolheu.`,
  },
  followUps: [],
  exercise: `## Exercise

Write two STAR outlines from your real work (EDGE and/or EduNex/Memora/DIT). Remove every number you cannot source. Practice saying “I don’t remember the exact figure; here’s what improved operationally…”`,
  checklist: [
    { id: "c1", label: "Structure answers as STAR" },
    { id: "c2", label: "Use only real personal project cases" },
    { id: "c3", label: "State trade-offs honestly" },
    { id: "c4", label: "Refuse invented metrics \u2014 including in practice runs" },
  ],
  sourceQuestion: 15,
};
