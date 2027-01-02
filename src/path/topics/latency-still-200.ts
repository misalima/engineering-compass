import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "latency-still-200",
  moduleId: "production-storytelling",
  title: "Latency rises while the API returns 200",
  summary: "Investigate across app, DB, cache, and dependencies using percentiles and traces \u2014 not averages alone.",
  status: "draft",
  reading: `## What this topic covers

Investigate across app, DB, cache, and dependencies using percentiles and traces — not averages alone. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "An endpoint\u2019s latency suddenly increases in production, but the application is still returning successful responses. How would you investigate the problem across the API, database, cache, and external dependencies?",
    tips: `- Comece definindo alcance e momento: quais rotas, tenants, percentis de latência e mudanças recentes? Médias e status 200 podem esconder degradação importante.
- Use traces e correlação para separar tempo de aplicação, espera em pools, banco, Redis e dependências externas. Verifique também filas internas e saturação.
- Em Node, observe atraso do event loop e GC; em Go, perfis, GC e crescimento de goroutines conforme os sinais encontrados.
- No PostgreSQL, diferencie consulta lenta de espera por lock ou conexão. No cache, veja hit rate, latência e falhas; em chamadas externas, examine DNS, conexão e tempo de resposta.
- Verifique limites de CPU/memória, throttling e alterações de tráfego. Não conclua que aumentar réplicas resolve: isso pode pressionar ainda mais o banco.
- Mitigue de acordo com a evidência e compare os indicadores depois. Defina timeouts e alertas orientados à experiência do usuário, não apenas à disponibilidade do processo.`,
  },
  followUps: [],
  exercise: `## Exercise

Write a one-page incident script for “p99 doubled, success rate flat.” Include the first five graphs/queries you would open for a Nest+Prisma+Redis+BullMQ stack.`,
  checklist: [
    { id: "c1", label: "Use percentiles and scope before diving" },
    { id: "c2", label: "Split latency with traces/correlation" },
    { id: "c3", label: "Check runtime-specific signals (event loop vs goroutines)" },
    { id: "c4", label: "Separate DB slowness from lock/pool waits" },
    { id: "c5", label: "Avoid \u201cadd replicas\u201d as a default conclusion" },
  ],
  sourceQuestion: 30,
};
