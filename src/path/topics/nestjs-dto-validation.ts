import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-dto-validation",
  moduleId: "node-nestjs",
  title: "DTO validation and ValidationPipe",
  summary: "Runtime-validate DTOs; whitelist unexpected fields; never pass raw bodies to the ORM.",
  status: "draft",
  reading: `## What this topic covers

Runtime-validate DTOs; whitelist unexpected fields; never pass raw bodies to the ORM. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you validate and transform incoming request data in NestJS, and how do you prevent clients from passing unexpected fields to your application?",
    tips: `- Diferencie tipagem estática de validação em runtime: uma interface TypeScript não valida JSON recebido pela rede.
- Explique o uso de DTOs em classes e ValidationPipe com decorators de validação.
- Diferencie whitelist, que remove propriedades sem decorators de validação, de forbidNonWhitelisted, que pode rejeitar a entrada quando usado com whitelist.
- Fale de transformação explícita de parâmetros e tenha cuidado com coerções automáticas, especialmente booleanos e números. Não presuma que transformar é o mesmo que validar.
- Não passe o corpo inteiro diretamente ao ORM. Mapeie campos permitidos e derive tenant, dono e permissões do contexto autenticado.
- Mencione validação de objetos aninhados quando aplicável, sem confundir validação de formato com regras de negócio.`,
  },
  followUps: [],
  exercise: `## Exercise

POST a body with an extra \`role: "admin"\` field. Show it stripped with \`whitelist\` and rejected with \`forbidNonWhitelisted\`. Then map only \`content\` into a Prisma create for a Memora-like model.`,
  checklist: [
    { id: "c1", label: "Separate TypeScript types from runtime validation" },
    { id: "c2", label: "Configure ValidationPipe with whitelist / forbidNonWhitelisted" },
    { id: "c3", label: "Avoid unsafe implicit conversions" },
    { id: "c4", label: "Map DTO \u2192 domain fields; never dump req.body into the ORM" },
  ],
  sourceQuestion: 20,
};
