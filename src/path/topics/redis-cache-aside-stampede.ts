import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "redis-cache-aside-stampede",
  moduleId: "redis-bullmq",
  title: "Cache-aside and stampede prevention",
  summary: "Look-aside caching with TTL, plus lock/jitter to stop thundering herds.",
  status: "draft",
  reading: `## What this topic covers

Look-aside caching with TTL, plus lock/jitter to stop thundering herds. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do you implement caching with Redis in a distributed environment, and how do you prevent common issues like cache stampede (thundering herd)?",
    tips: `- Explica o padrão clássico: Cache-Aside (Look-Aside). A aplicação consulta o Redis; se tiver cache hit, devolve; se der miss, busca no Postgres, salva no Redis com um TTL (Time-To-Live) bem definido e retorna pro cliente.
- Sobre o problema de **Cache Stampede / Thundering Herd**: acontece quando uma chave muito acessada expira de repente, e milhares de requisições simultâneas tomam miss ao mesmo tempo e batem todas no Postgres de uma vez, derrubando o banco.
- Como você resolve isso:
  - Lock distribuído no Redis (\`SET NX EX\`): apenas uma thread/requisição ganha a permissão de ir ao banco recarregar o cache; as outras aguardam alguns milissegundos.
  - Variação aleatória no TTL (Jitter): adicionar alguns segundos randômicos no TTL pra chaves não expirarem exatamente no mesmo segundo.`,
  },
  followUps: [],
  exercise: `## Exercise

Write a failing test that simulates 100 parallel misses on one key without a lock (count DB calls). Add SET NX EX and show DB calls drop near 1.`,
  checklist: [
    { id: "c1", label: "Explain cache-aside hit/miss/TTL" },
    { id: "c2", label: "Define cache stampede" },
    { id: "c3", label: "Describe Redis lock and TTL jitter mitigations" },
    { id: "c4", label: "Know cache is not the source of truth" },
  ],
  sourceQuestion: 10,
};
