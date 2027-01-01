import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-memory-pprof",
  moduleId: "go-interviews",
  title: "Memory allocations and pprof",
  summary: "Measure allocations before tuning; use benchmem and pprof, not intuition.",
  status: "draft",
  reading: `## What this topic covers

Measure allocations before tuning; use benchmem and pprof, not intuition. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How would you investigate and reduce excessive memory allocations in a Go service that processes large payloads?",
    tips: `- Comece medindo com benchmarks, go test -benchmem e perfis de memória com pprof. Diferencie volume de alocações de memória ainda retida.
- Procure cópias desnecessárias, conversões frequentes entre string e []byte, buffers grandes retidos e carregamento integral de arquivos que poderiam ser processados em streaming.
- Considere pré-alocar slices quando o tamanho esperado é conhecido e impor limites ao tamanho das entradas.
- Use sync.Pool apenas se a medição justificar. Ele não é cache persistente nem garante que um objeto continuará disponível; cuidado com buffers grandes e dados sensíveis reutilizados.
- Compare antes e depois em latência, alocações e consumo de memória. Não otimize só por intuição.`,
  },
  followUps: [],
  exercise: `## Exercise

Write two benchmarks: one that concatenates strings in a loop, one that uses \`strings.Builder\`. Compare \`-benchmem\`. Then capture a heap profile from a small server that \`ReadAll\`s a large body versus a decoder stream.`,
  checklist: [
    { id: "c1", label: "Use benchmarks and pprof before changing code" },
    { id: "c2", label: "Distinguish allocation volume from retained memory" },
    { id: "c3", label: "Spot string/[]byte churn and unbounded ReadAll" },
    { id: "c4", label: "Explain when sync.Pool helps and when it hurts" },
    { id: "c5", label: "Compare before/after with numbers from your measurements" },
  ],
  sourceQuestion: 18,
};
