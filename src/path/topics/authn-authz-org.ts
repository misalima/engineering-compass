import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "authn-authz-org",
  moduleId: "architecture-security",
  title: "Authentication and authorization per organization",
  summary: "Authn identifies; authz decides. Enforce org membership and roles beyond JWT presence.",
  status: "draft",
  reading: `## What this topic covers

Authn identifies; authz decides. Enforce org membership and roles beyond JWT presence. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you implement authentication and authorization in a NestJS API when different users have different permissions within the same organization?",
    tips: `- Separe autenticação, que identifica o usuário, de autorização, que decide o que ele pode fazer sobre um recurso.
- Explique guards e políticas baseadas em papéis ou atributos. Validar um token não é autorização suficiente.
- Verifique vínculo com a organização e acesso ao recurso solicitado. Não confie apenas em organization ID enviado pelo cliente.
- Ao usar JWT, valide assinatura, expiração e os demais parâmetros esperados, como issuer e audience quando aplicáveis. Pense em rotação de chaves e revogação conforme o risco.
- Evite checar permissões só no controller: regras críticas também precisam ser respeitadas pelos casos de uso chamados por outros caminhos.
- Cite testes negativos: usuário de outra organização, papel insuficiente, token inválido e acesso a um objeto sem permissão.`,
  },
  followUps: [],
  exercise: `## Exercise

List negative tests: other org, insufficient role, invalid token, object-level deny. Implement one guard + one use-case check for the same rule.`,
  checklist: [
    { id: "c1", label: "Separate authentication from authorization" },
    { id: "c2", label: "Derive org context from trusted identity" },
    { id: "c3", label: "Validate JWT claims appropriately" },
    { id: "c4", label: "Enforce critical authz outside controllers too" },
    { id: "c5", label: "Name negative test cases" },
  ],
  sourceQuestion: 21,
};
