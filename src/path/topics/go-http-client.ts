import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-http-client",
  moduleId: "go-interviews",
  title: "Go HTTP client timeouts and reuse",
  summary: "Reuse Client/Transport, set layered timeouts, propagate context, and drain bodies safely.",
  status: "draft",
  reading: `## What this topic covers

Reuse Client/Transport, set layered timeouts, propagate context, and drain bodies safely. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you configure an HTTP client in Go to communicate with an external service, including timeouts, connection reuse, and cancellation?",
    tips: `- Explique que http.Client e Transport devem ser reutilizados; criar um transporte novo por chamada prejudica o reaproveitamento de conexões.
- Defina limites de tempo compatíveis com a operação. Diferencie prazo total da requisição de limites de conexão, handshake TLS e espera pelos headers.
- Propague context com http.NewRequestWithContext para que o cancelamento da operação também interrompa a chamada externa.
- Feche response.Body e trate a leitura do corpo com limites. Para reutilização de conexão HTTP/1.x, a leitura até EOF e o fechamento importam; não leia uma resposta ilimitada apenas para preservar a conexão.
- Lembre que respostas HTTP 4xx/5xx não são, por si só, erros de transporte retornados por Do. Analise o status e só repita operações quando for seguro.`,
  },
  followUps: [],
  exercise: `## Exercise

Build a shared client helper and a test that cancels the context mid-flight (httptest that blocks). Confirm \`Do\` returns when the context is canceled and that the body is closed.`,
  checklist: [
    { id: "c1", label: "Reuse http.Client and Transport" },
    { id: "c2", label: "Distinguish dial/TLS/header timeouts from overall Timeout" },
    { id: "c3", label: "Propagate context with NewRequestWithContext" },
    { id: "c4", label: "Limit and close response bodies for connection reuse" },
    { id: "c5", label: "Treat 4xx/5xx as application statuses, not transport failures from Do" },
  ],
  sourceQuestion: 17,
};
