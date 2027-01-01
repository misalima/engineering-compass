import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-errors-across-layers",
  moduleId: "go-interviews",
  title: "Errors across Go layers",
  summary: "Wrap with %w, inspect with errors.Is/As, and map to HTTP only at the edge.",
  status: "draft",
  reading: `## What this topic covers

Wrap with %w, inspect with errors.Is/As, and map to HTTP only at the edge. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you handle errors in Go across multiple application layers, and how do you preserve enough context for debugging without exposing sensitive details to API clients?",
    tips: `- Explique como acrescentar contexto ao erro com fmt.Errorf e %w, preservando a causa para inspeção com errors.Is e errors.As.
- Diferencie erros esperados de negócio, como recurso inexistente, de falhas inesperadas de infraestrutura. Não decida o status HTTP dentro do domínio.
- Na borda HTTP, mapeie erros para respostas consistentes e seguras. Não devolva SQL, credenciais ou detalhes internos ao cliente.
- Evite registrar o mesmo erro em todas as camadas. Preserve contexto e registre na fronteira responsável pelo tratamento, com request ID.
- Se perguntarem sobre panic, explique que não é o mecanismo normal para erros recuperáveis de negócio.`,
  },
  followUps: [],
  exercise: `## Exercise

In a tiny three-layer sketch (repo → service → HTTP), return \`ErrNotFound\` from the service using \`%w\`, assert with \`errors.Is\` in a test, and ensure the HTTP handler never returns the wrapped SQL message.`,
  checklist: [
    { id: "c1", label: "Wrap causes with fmt.Errorf and %w" },
    { id: "c2", label: "Branch with errors.Is / errors.As" },
    { id: "c3", label: "Keep HTTP status mapping out of the domain" },
    { id: "c4", label: "Avoid logging the same error in every layer" },
    { id: "c5", label: "Explain why panic is not for ordinary business errors" },
  ],
  sourceQuestion: 16,
};
