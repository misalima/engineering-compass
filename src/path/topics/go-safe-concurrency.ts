import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-safe-concurrency",
  moduleId: "go-interviews",
  title: "Safe concurrency in Go",
  summary: "Prevent goroutine leaks and races with context, WaitGroup, mutexes, and -race.",
  status: "draft",
  reading: `## What this topic covers

Prevent goroutine leaks and races with context, WaitGroup, mutexes, and -race. This draft is a short placeholder while the mini-course is researched from official docs and other respected sources. The interview question and hints below are already in place; reading chapters, sources, videos, and follow-ups will be filled in over time.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "In Go, how do you handle concurrency safely using goroutines and channels, and how do you prevent goroutine leaks or race conditions?",
    tips: `- Não fica só no básico de "boto 'go func()' e pronto". Explica que goroutine em Go é leve, mas se ficar bloqueada esperando canal sem fechar ou sem contexto de cancelamento, ela vaza memória no servidor.
- Cita o uso de \`context.WithTimeout\` ou \`context.WithCancel\` pra controlar ciclo de vida da goroutine.
- Fala de \`sync.WaitGroup\` pra sincronizar término de tarefas e \`sync.Mutex\` / \`sync.RWMutex\` pra evitar race condition quando compartilha ponteiro ou memória.
- Se te apertarem com ferramentas, solta que roda os testes com a flag \`-race\` (\`go test -race\`) pra pegar race conditions no CI antes de ir pra prod.`,
  },
  followUps: [],
  exercise: `## Exercise

1. Write a function that starts N goroutines writing to one slice **without** a mutex, then run \`go test -race\`.
2. Fix it with \`sync.Mutex\` (or a channel of results).
3. Add \`context.WithCancel\` so the first error cancels siblings, and prove with a slow stub that siblings stop.`,
  checklist: [
    { id: "c1", label: "Explain how a goroutine leaks when blocked on a channel or missing cancel" },
    { id: "c2", label: "Use context.WithTimeout/WithCancel to bound goroutine lifetime" },
    { id: "c3", label: "Join work with WaitGroup and protect shared memory with Mutex/RWMutex" },
    { id: "c4", label: "Run go test -race and describe what it catches" },
  ],
  sourceQuestion: 1,
};
