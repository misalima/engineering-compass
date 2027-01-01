import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "hexagonal-ports-adapters",
  moduleId: "architecture-security",
  title: "Hexagonal architecture (ports and adapters)",
  summary: "Keep domain use-cases free of Prisma/GORM/HTTP/BullMQ details via ports and adapters.",
  status: "draft",
  reading: `## What this topic covers

Keep domain use-cases free of Prisma/GORM/HTTP/BullMQ details via ports and adapters. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you implement Hexagonal Architecture (Ports and Adapters) in Go or NestJS, and what concrete problem does it solve for you?",
    tips: `- Não entra na defensiva acadêmica cheia de jargão de livro. Explica em termos práticos: o miolo da aplicação (entidades e regras de negócio/use cases) não depende de detalhes externos como Prisma, GORM, Postgres, HTTP ou BullMQ.
- **Ports** são as interfaces (ex: \`UserRepository\`, \`PaymentGateway\`). O domínio define o contrato que ele precisa.
- **Adapters** são as implementações concretas (ex: \`PostgresUserRepositoryWithPrisma\`, \`StripeAdapter\`).
- O benefício real que você defende: você consegue trocar ou atualizar o banco/ORM, trocar de Express pra Fastify no Nest, ou fazer testes unitários mocando apenas a interface, sem precisar subir banco de dados nem quebrar regra de negócio.`,
  },
  followUps: [],
  exercise: `## Exercise

Draw ports for “enqueue report” and “save user” for a Nest or Go service you know. List one adapter each for Postgres and for an in-memory test fake.`,
  checklist: [
    { id: "c1", label: "Explain domain independence from frameworks in plain language" },
    { id: "c2", label: "Define ports vs adapters with examples" },
    { id: "c3", label: "Name testability and replaceability as the real benefits" },
    { id: "c4", label: "Map the idea to Nest modules or Go packages you use" },
  ],
  sourceQuestion: 5,
};
