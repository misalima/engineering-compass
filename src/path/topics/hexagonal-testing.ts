import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "hexagonal-testing",
  moduleId: "architecture-security",
  title: "Testing hexagonal applications",
  summary: "Unit-test domain with fakes; integration-test real Postgres/Redis adapters; e2e only critical flows.",
  status: "draft",
  reading: `## What this topic covers

Unit-test domain with fakes; integration-test real Postgres/Redis adapters; e2e only critical flows. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you test a NestJS or Go application using Hexagonal Architecture? Which scenarios would you cover with unit, integration, and end-to-end tests?",
    tips: `- Teste regras de negócio e casos de uso sem subir infraestrutura, substituindo ports por fakes ou mocks adequados.
- Em testes de integração, valide adapters reais com PostgreSQL e Redis, incluindo constraints, transações, serialização e comportamento de consultas.
- Não presuma que SQLite ou um mock do ORM reproduzem o comportamento do PostgreSQL.
- Reserve testes end-to-end para fluxos críticos, incluindo autenticação, validação, persistência e respostas HTTP.
- Cubra falhas, cancelamento, reentrega de jobs e concorrência relevante. Evite sleeps arbitrários em testes assíncronos; prefira sincronização e limites de espera explícitos.
- Se houver contratos entre serviços, explique como verificá-los. Cobertura de linhas alta não garante que os cenários de risco foram testados.`,
  },
  followUps: [],
  exercise: `## Exercise

For one Nest or Go use-case, write: 1 unit test with a fake port, 1 integration test hitting Postgres, and a short note on what you would cover in e2e only.`,
  checklist: [
    { id: "c1", label: "Unit-test use-cases with fakes/mocks" },
    { id: "c2", label: "Integration-test real adapters on Postgres/Redis" },
    { id: "c3", label: "Reserve e2e for critical paths" },
    { id: "c4", label: "Cover failure/retry/concurrency without sleeps" },
  ],
  sourceQuestion: 28,
};
