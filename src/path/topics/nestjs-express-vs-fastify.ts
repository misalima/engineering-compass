import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-express-vs-fastify",
  moduleId: "node-nestjs",
  title: "Express vs Fastify under NestJS",
  summary: "Know the default Express platform, when Fastify\u2019s throughput matters, and middleware trade-offs.",
  status: "draft",
  reading: `## What this topic covers

Know the default Express platform, when Fastify’s throughput matters, and middleware trade-offs. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "When building APIs with NestJS, what are the differences between Express and Fastify underlying platforms, and when would you switch?",
    tips: `- Contexto: por padrão, o NestJS usa o \`platform-express\`. O Express é o padrão da indústria no Node há mais de uma década, tem uma infinidade de middlewares compatíveis e uma comunidade gigantesca, mas foi construído com arquitetura mais antiga e é mais lento em throughput alto.
- O \`platform-fastify\`: focado em altíssima performance, com serialização de JSON extremamente rápida (via schemas) e menor overhead por requisição, chegando a dar 2x a 3x mais requisições por segundo.
- Quando trocar: se o throughput da API for gargalo real e você precisar economizar CPU/memória no Node.
- Cuidado sênior: você troca para Fastify ciente de que alguns middlewares legados feitos para \`(req, res, next)\` do Express não funcionam direto sem adapters, e detalhes de manipulação de headers/streams mudam levemente.`,
  },
  followUps: [],
  exercise: `## Exercise

List three Express middlewares you rely on. For each, note whether a Fastify equivalent or adapter exists. Write the decision criteria you would use before migrating an EDGE-style API.`,
  checklist: [
    { id: "c1", label: "State Nest\u2019s default Express platform" },
    { id: "c2", label: "Explain Fastify\u2019s performance focus and JSON schema serialization" },
    { id: "c3", label: "Name middleware compatibility as the main migration risk" },
    { id: "c4", label: "Tie the switch to a measured throughput bottleneck" },
  ],
  sourceQuestion: 12,
};
