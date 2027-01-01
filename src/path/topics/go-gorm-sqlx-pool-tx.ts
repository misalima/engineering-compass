import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-gorm-sqlx-pool-tx",
  moduleId: "go-interviews",
  title: "GORM vs sqlx, pooling and transactions",
  summary: "Choose ORM vs sqlx by control needs; configure sql.DB pool limits; pass *sql.Tx explicitly.",
  status: "draft",
  reading: `## What this topic covers

Choose ORM vs sqlx by control needs; configure sql.DB pool limits; pass *sql.Tx explicitly. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "When accessing PostgreSQL in Go, how do you decide between GORM and sqlx, and how do you handle database connection pooling and transactions?",
    tips: `- Seja honesto com critério técnico: GORM acelera muito o início e operações de CRUD simples, mas em regras complexas ou relatórios pesados o SQL gerado pode esconder armadilhas de performance e queries extras.
- O \`sqlx\` te dá controle total do SQL cru sem abrir mão de mapear direto pra struct, o que facilita muito otimizar na mão e ler o execution plan sem surpresas.
- Menciona que você configura o pool do driver nativo (\`sql.DB\`): \`SetMaxOpenConns\`, \`SetMaxIdleConns\` e \`SetConnMaxLifetime\`, pra aplicação não estourar as conexões do Postgres em picos de tráfego.
- Sobre transação: explica que em Go a transação (\`*sql.Tx\`) precisa ser passada explicitamente no contexto ou no repositório pra garantir atomicidade (commit/rollback seguro).`,
  },
  followUps: [],
  exercise: `## Exercise

Compare one GORM \`Preload\` query’s logged SQL with an equivalent sqlx query. Configure MaxOpenConns for a local Postgres and show what happens if two apps each open more than the server allows.`,
  checklist: [
    { id: "c1", label: "State an honest criterion for GORM vs sqlx" },
    { id: "c2", label: "Configure SetMaxOpenConns / MaxIdleConns / ConnMaxLifetime" },
    { id: "c3", label: "Pass *sql.Tx explicitly through the repository" },
    { id: "c4", label: "Explain a case from your GORM auth service vs raw SQL needs" },
  ],
  sourceQuestion: 2,
};
