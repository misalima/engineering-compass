import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-request-pipeline",
  moduleId: "node-nestjs",
  title: "Middleware, guards, interceptors, pipes and filters",
  summary: "Put each cross-cutting concern in the right Nest layer of the request pipeline.",
  status: "draft",
  reading: `## What this topic covers

Put each cross-cutting concern in the right Nest layer of the request pipeline. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "Can you explain the roles of middleware, guards, interceptors, pipes, and exception filters in NestJS? When would you use each one?",
    tips: `- Middleware atua antes do handler e pode cuidar de tarefas como correlação da requisição e preparação de contexto.
- Guards decidem se a execução está autorizada, com acesso ao contexto de execução e aos metadados da rota.
- Pipes validam e transformam argumentos recebidos pelo handler.
- Interceptors envolvem a execução e podem medir duração ou transformar respostas; exception filters traduzem exceções não tratadas em respostas apropriadas.
- Explique o fluxo geral: middleware, guards, interceptors na entrada, pipes, handler e retorno pelos interceptors. Filtros entram no caminho de exceções não tratadas.
- Use exemplos concretos sem colocar autorização em um interceptor só porque ele também acessa a requisição.`,
  },
  followUps: [],
  exercise: `## Exercise

Draw the Nest pipeline on paper. Implement a correlation-id middleware, a role guard, a transform pipe, a timing interceptor, and a filter — and write one sentence each on why that concern belongs there.`,
  checklist: [
    { id: "c1", label: "Order the Nest request pipeline correctly" },
    { id: "c2", label: "Assign authz to guards, validation to pipes" },
    { id: "c3", label: "Use interceptors for wrap-around concerns, not authorization" },
    { id: "c4", label: "Explain where exception filters run" },
  ],
  sourceQuestion: 19,
};
