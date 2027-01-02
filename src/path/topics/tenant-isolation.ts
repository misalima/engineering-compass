import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "tenant-isolation",
  moduleId: "architecture-security",
  title: "Tenant isolation across Postgres, Redis and jobs",
  summary: "Isolate by design in DB, cache keys, and workers \u2014 not only in HTTP middleware.",
  status: "draft",
  reading: `## What this topic covers

Isolate by design in DB, cache keys, and workers — not only in HTTP middleware. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you design tenant isolation in an application using PostgreSQL, Redis, and background jobs to prevent one customer from accessing another customer\u2019s data?",
    tips: `- Compare tabelas compartilhadas com tenant ID, schemas separados e bancos separados. A escolha depende de risco, operação, custo e requisitos do produto.
- Obtenha o contexto do tenant a partir de identidade autenticada e autorização, não apenas de um campo recebido na requisição.
- No banco, considere constraints e relacionamentos que incluam o tenant para impedir referências cruzadas. Row-Level Security pode adicionar defesa, mas exige configuração e testes corretos.
- Ao usar contexto por conexão ou por transação para RLS, tome cuidado com pools e vazamento de estado entre tenants. Considere também papéis que podem contornar políticas.
- Inclua tenant nas chaves de cache e no contexto dos jobs. O worker também precisa aplicar isolamento; estar fora da requisição HTTP não dispensa autorização de domínio.
- Teste tentativas de acesso cruzado em leitura, escrita, cache, exportação e processamento assíncrono.`,
  },
  followUps: [],
  exercise: `## Exercise

Threat-model a cross-tenant read via cache and via a background job. Add the missing tenant key and a worker-side check.`,
  checklist: [
    { id: "c1", label: "Compare shared-table vs schema vs DB isolation" },
    { id: "c2", label: "Source tenant from auth, not client input alone" },
    { id: "c3", label: "Include tenant in cache keys and jobs" },
    { id: "c4", label: "Test cross-tenant attempts on read/write/async paths" },
  ],
  sourceQuestion: 29,
};
