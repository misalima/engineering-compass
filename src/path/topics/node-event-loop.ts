import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "node-event-loop",
  moduleId: "node-nestjs",
  title: "Node.js event loop and CPU-heavy work",
  summary: "Know the phases, and keep CPU-heavy work off the main JavaScript thread.",
  status: "draft",
  reading: `## What this topic covers

Know the phases, and keep CPU-heavy work off the main JavaScript thread. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "Can you explain the Node.js Event Loop phases, and how CPU-intensive tasks can affect a NestJS application's responsiveness?",
    tips: `- Mostra que você entende o core do Node: ele roda num single-thread pra execução do código JavaScript, orquestrado pela libuv com thread pool pra operações de I/O de disco/crypto.
- Explica que se alguém colocar um processamento pesado síncrono (ex: hash pesado, parse de JSON gigante ou loop matemático) na thread principal, o event loop trava e nenhuma outra requisição HTTP é respondida enquanto isso não terminar.
- A solução sênior: tirar essa carga da thread principal usando Worker Threads, ou melhor ainda na sua stack, jogando essa tarefa pesada pra uma fila assíncrona (BullMQ com Redis) ou pra um microserviço em Go, que lida com concorrência paralela em multi-core de forma nativa e muito mais barata.`,
  },
  followUps: [],
  exercise: `## Exercise

Write a tiny Express/Nest handler that runs a busy loop for 2 seconds and show that a parallel \`/health\` request waits. Then move the loop to a Worker Thread or a queue and compare.`,
  checklist: [
    { id: "c1", label: "Describe the single-threaded JS execution model and libuv\u2019s role" },
    { id: "c2", label: "Explain how sync CPU work freezes HTTP responsiveness" },
    { id: "c3", label: "Name Worker Threads, cluster, BullMQ, or a Go service as offload options" },
    { id: "c4", label: "Relate the answer to Nest + BullMQ at EDGE" },
  ],
  sourceQuestion: 3,
};
