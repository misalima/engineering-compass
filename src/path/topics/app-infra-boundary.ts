import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "app-infra-boundary",
  moduleId: "production-storytelling",
  title: "Application readiness and the infra boundary",
  summary: "Twelve-factor config, liveness/readiness, structured logs, and graceful shutdown.",
  status: "draft",
  reading: `## What this topic covers

Twelve-factor config, liveness/readiness, structured logs, and graceful shutdown. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "Since your primary expertise is in backend software architecture, how do you handle application readiness, configuration, and monitoring before handing it off to an infra or DevOps team?",
    tips: `- Aqui é o pulo do gato pra contornar sua limitação em Kubernetes/AWS sem parecer júnior: mostre que você domina a **fronteira** entre a aplicação e a infraestrutura!
- Explica que seu papel como sênior de backend é entregar uma aplicação pronta pra qualquer orquestrador (Docker, K8s, ECS):
  1. Configuração via variáveis de ambiente seguindo o Twelve-Factor App (sem segredos commitados no código).
  2. Implementação de endpoints de observabilidade: \`/health/live\` (liveness: o processo está vivo?) e \`/health/ready\` (readiness: conexão com Postgres e Redis estão saudáveis?). No Nest você usa o \`@nestjs/terminus\`.
  3. Structured Logging: logs em JSON estruturado com correlation ID (request ID) pra facilitar a busca no Datadog/Elasticsearch.
  4. Graceful Shutdown: escutar \`SIGTERM\` e fechar conexões de banco e workers do BullMQ com segurança antes de matar o container.`,
  },
  followUps: [],
  exercise: `## Exercise

Add live/ready endpoints to a sample Nest app. On SIGTERM, stop the HTTP server, close the queue, then disconnect Prisma — in that order — and log each step.`,
  checklist: [
    { id: "c1", label: "Configure via environment (twelve-factor)" },
    { id: "c2", label: "Differentiate liveness vs readiness" },
    { id: "c3", label: "Emit structured logs with correlation ids" },
    { id: "c4", label: "Gracefully shut down DB and queue workers on SIGTERM" },
  ],
  sourceQuestion: 14,
};
