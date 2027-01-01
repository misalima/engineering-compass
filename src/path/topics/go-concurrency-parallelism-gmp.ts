import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-concurrency-parallelism-gmp",
  moduleId: "go-interviews",
  title: "Concurrency vs parallelism and the GMP scheduler",
  summary: "Separate composition from multi-core execution, and explain Go\u2019s GMP model versus Node\u2019s event loop.",
  status: "draft",
  reading: `## What this topic covers

Separate composition from multi-core execution, and explain Go’s GMP model versus Node’s event loop. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "What is the difference between concurrency and parallelism, and how do Go's runtime scheduler (GMP model) and Node's event loop manage them?",
    tips: `- Definição clara: Concorrência é lidar com muitas coisas ao mesmo tempo (composição e estrutura). Paralelismo é fazer muitas coisas ao mesmo tempo fisicamente (execução simultânea em múltiplos cores de CPU).
- No Node.js: concorrência por cooperação com I/O não bloqueante na thread principal do Event Loop. Pra ter paralelismo de CPU real no Node, precisa subir múltiplos processos (cluster) ou Worker Threads.
- No Go: o Go tem paralelismo e concorrência nativos. O runtime dele usa o modelo **GMP** (Goroutines, Machines/threads do OS, Processors lógicos). O scheduler do Go aloca milhares de goroutines leves em poucas threads do sistema operacional, distribuindo-as por todos os núcleos da máquina automaticamente.`,
  },
  followUps: [],
  exercise: `## Exercise

Explain out loud, under two minutes: (1) concurrency vs parallelism, (2) what G, M, and P mean, (3) what you would move off Nest’s event loop to Go or BullMQ and why.`,
  checklist: [
    { id: "c1", label: "Define concurrency vs parallelism without mixing them" },
    { id: "c2", label: "Describe GMP at a high level" },
    { id: "c3", label: "Contrast with Node\u2019s event loop and when Worker Threads/cluster appear" },
    { id: "c4", label: "Give one concrete example from your Go vs Nest experience" },
  ],
  sourceQuestion: 11,
};
