# Engineering Compass

Personal interview study path, published at [skills.misaellima.com](https://skills.misaellima.com).

The app is a **linear Path**: ordered modules and topics, each with three progress states (Not started / Studying / Mastered), plus Settings. Legacy compass data (assessments, study log, milestones, projects) stays in the database and can be exported from Settings — it is no longer shown in the main UI.

```bash
pnpm install
cp .env.example .env.local   # fill in the values
pnpm db:migrate && pnpm db:seed
pnpm dev
```

Local browser verification without GitHub/Neon (never use in production):

```bash
# in .env.local
AUTH_SECRET=dev-secret
AUTH_DEV_BYPASS=1
DEV_USE_PGLITE=1
AUTH_OWNER_GITHUB_ID=0
```

## Scripts

- `pnpm test`: unit and integration tests (Vitest)
- `pnpm typecheck`, `pnpm lint`
- `pnpm db:generate`: create a migration after editing `src/db/schema.ts`
- `pnpm db:migrate`: apply migrations
- `pnpm db:seed`: load Standard v1.1 + legacy career path catalog (idempotent; kept for export/history)

## Structure

- `src/path/`: linear path modules, next-step logic, and **topic mini-course content**
- `src/growth/`, `src/standard/`, `src/progression/`, `src/roadmap/`: legacy catalog and rules (still used by export and tests; not primary UI)
- `src/db/`: Drizzle schema, client, and query functions (take a `db`, no auth, tested on PGlite)
- `src/data/`: server-only data access layer; checks the owner, then calls `src/db/`
- `src/app/`: routes and Server Actions — primary UI is `/` (Path), `/path/[topicId]`, `/topics`, `/settings`
- `src/components/`, `src/lib/`: UI and pure helpers
- `src/styles/tokens.css`: color tokens as `light-dark(light, dark)`

## Editing path topic content

Each topic is one TypeScript file under `src/path/topics/`. The ordered modules live in `src/path/modules.ts`. Types are in `src/path/types.ts`. After adding a file, import it from `src/path/catalog.ts` and list its `id` in the right module’s `topicIds`.

### Schema (render order on the topic page)

1. `reading` — long-form Markdown. Split into short chapters with `##` headings (the page builds a table of contents from those headings; code fences are fine).
2. `sources` — `{ title, author, url, type: "doc" | "book" | "article" | "talk" }[]` (leave `[]` until researched; do not invent URLs).
3. `videos` — `{ title, channel, url, duration? }[]` (leave `[]` until researched).
4. `interviewQuestion` — `{ question, tips }` (English question; Portuguese “Dicas pra responder” verbatim when the topic maps to a sourced interview question).
5. `followUps` — `{ question, answerOutline }[]` (collapsible on the page; leave `[]` until researched).
6. `exercise` — Markdown hands-on task.
7. `checklist` — 3–6 `{ id, label }` items defining “Mastered”.

Also set:

- `status: "draft" | "researched"` — editorial readiness of the mini-course (separate from the learner’s Not started / Studying / Mastered progress in the database).
- `id`, `moduleId`, `title`, `summary`
- optional `sourceQuestion` (1–30) when the topic maps to the interview pack

### Example

```ts
import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-di-scopes-lifecycle",
  moduleId: "node-nestjs",
  title: "Dependency injection, provider scopes and lifecycle hooks",
  summary: "Singleton vs request scope, and shutdown hooks that close DB/queues.",
  status: "draft",
  reading: `## What this topic covers

Short placeholder while sources are researched.`,
  sources: [],
  videos: [],
  interviewQuestion: {
    question: "How do NestJS dependency injection and lifecycle hooks work...?",
    tips: `- Explica primeiro o padrão: por padrão, tudo no NestJS é **Singleton**.`,
  },
  followUps: [],
  exercise: `## Exercise

Sketch a singleton service and a request-scoped provider; compare constructor counts.`,
  checklist: [
    { id: "c1", label: "Explain why Nest defaults to singleton providers" },
    { id: "c2", label: "Describe the cost of Scope.REQUEST" },
    { id: "c3", label: "Name the main lifecycle hooks" },
  ],
  sourceQuestion: 4,
};
```

When a topic is researched from official docs / books / talks, fill `reading`, `sources`, `videos`, and `followUps`, then set `status: "researched"`. Empty `sources`, `videos`, and `followUps` stay hidden in the UI. Draft topics show a subtle “Draft content, being researched” badge.

Learner progress (`path_topic_progress`) is additive in Postgres and starts empty; it does not migrate or overwrite legacy assessment/study tables. Use **Export old progress (JSON)** in Settings for the legacy data.

## Legacy reference docs

Older roadmap/standard docs remain under `docs/` for history. The primary product surface is the linear Path described above.
