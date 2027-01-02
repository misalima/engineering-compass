import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "pg-offset-vs-cursor",
  moduleId: "postgres-depth",
  title: "Offset vs cursor pagination",
  summary: "Offset is simple but degrades; keyset/cursor needs deterministic order and a tie-breaker.",
  status: "draft",
  reading: `## What this topic covers

Offset is simple but degrades; keyset/cursor needs deterministic order and a tie-breaker. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "What are the trade-offs between offset-based and cursor-based pagination in PostgreSQL, especially for large or frequently updated datasets?",
    tips: `- OFFSET/LIMIT é simples e facilita navegar por número de página, mas offsets altos exigem processar e descartar muitas linhas.
- Inserções e exclusões entre consultas podem causar itens repetidos ou pulados na paginação por offset.
- Cursor/keyset usa a última posição vista para buscar a próxima página e precisa de ordenação determinística, geralmente com um desempate único.
- Se ordenar por data, considere data mais ID e um índice compatível com filtros e ordenação. Não use só uma data que pode se repetir.
- Explique os custos: saltar diretamente para uma página arbitrária é menos natural, e mudanças nas colunas de ordenação ainda podem afetar a navegação.
- Valide o cursor e os filtros. Cursor opaco não substitui autorização nem garante um snapshot consistente entre requisições.`,
  },
  followUps: [],
  exercise: `## Exercise

Implement both offset and keyset queries for a descending feed. Compare EXPLAIN costs at page 1 vs page 1000.`,
  checklist: [
    { id: "c1", label: "Explain OFFSET cost on deep pages" },
    { id: "c2", label: "Describe skipping/duplication under concurrent writes" },
    { id: "c3", label: "Implement keyset with deterministic order + unique tie-breaker" },
    { id: "c4", label: "Note trade-off for jumping to arbitrary pages" },
  ],
  sourceQuestion: 23,
};
