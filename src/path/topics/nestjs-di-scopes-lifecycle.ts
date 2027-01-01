import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-di-scopes-lifecycle",
  moduleId: "node-nestjs",
  title: "Dependency injection, provider scopes and lifecycle hooks",
  summary: "Default singleton providers, when request scope hurts, and shutdown hooks that close DB/queues.",
  status: "draft",
  reading: `## What this topic covers

Default singleton providers, when request scope hurts, and shutdown hooks that close DB/queues. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do NestJS dependency injection and lifecycle hooks work, and what are the trade-offs of using request-scoped versus default singleton providers?",
    tips: `- Explica primeiro o padrão: por padrão, tudo no NestJS é **Singleton**. A instância da classe é criada uma vez só na inicialização da aplicação e reaproveitada em todas as requisições, o que garante máxima performance e baixo consumo de memória.
- Se você mudar o scope pra \`Scope.REQUEST\`, o Nest cria uma nova instância de toda a árvore de injeção a cada requisição HTTP que chega. Isso destrói a performance se usado sem cuidado (pressão absurda no Garbage Collector do V8).
- Quando precisaria de Request Scope? Praticamente só pra casos como multi-tenancy dinâmico onde você precisa injetar o tenant ou credencial isolada por request. Se for só pra ler o usuário logado, passa o usuário via parâmetro/decorator na função do serviço e mantém os providers como Singleton.
- Cita os lifecycle hooks principais: \`onModuleInit\`, \`onApplicationBootstrap\`, e o \`onModuleDestroy\`/\`beforeApplicationShutdown\` (essencial pra fechar conexão de banco e filas com graceful shutdown).`,
  },
  followUps: [],
  exercise: `## Exercise

Create two Nest providers: singleton vs \`Scope.REQUEST\`. Log construction. Hit the route 100 times and compare constructor counts. Then implement \`beforeApplicationShutdown\` to close a fake queue connection.`,
  checklist: [
    { id: "c1", label: "Explain why Nest defaults to singleton providers" },
    { id: "c2", label: "Describe the performance cost of Scope.REQUEST" },
    { id: "c3", label: "Name a legitimate request-scope case (e.g. dynamic tenant wiring)" },
    { id: "c4", label: "List onModuleInit / onApplicationBootstrap / destroy shutdown hooks" },
    { id: "c5", label: "Prefer passing user via parameter/decorator over request-scoped services" },
  ],
  sourceQuestion: 4,
};
