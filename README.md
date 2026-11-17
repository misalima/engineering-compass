# Engineering Compass

Personal professional-development tracker, published at [skills.misaellima.com](https://skills.misaellima.com).

- Career path v2: [topics, milestones and research](docs/standard/career-path-v2.md)
- Study roadmap: [order, parallel tracks and research](docs/learning-roadmap.md)
- Roadmap interface: [List and Map behavior](docs/learning-roadmap-ux.md)
- Architecture: [boundaries, cache and rollout](docs/architecture.md)
- Original Standard: [docs/standard/standard-v1.1.md](docs/standard/standard-v1.1.md)
- Implementation plan: [docs/roadmap.md](docs/roadmap.md)

```bash
pnpm install
cp .env.example .env.local   # fill in the values
pnpm db:migrate && pnpm db:seed
pnpm dev
```

## Scripts

- `pnpm test`: unit and integration tests (Vitest)
- `pnpm typecheck`, `pnpm lint`
- `pnpm db:generate`: create a migration after editing `src/db/schema.ts`
- `pnpm db:migrate`: apply migrations
- `pnpm db:seed`: load Standard v1.1 + career path v2 topics, subtopics and links (idempotent)

## Structure

- `src/growth/`: career goals, topics, milestones, validation and pure recommendation rules
- `src/standard/`: frozen seed (`standard-v1.1.json`) and its schema
- `src/progression/`: pure level, domain, and metric rules
- `src/db/`: Drizzle schema, client, and query functions (take a `db`, no auth, tested on PGlite)
- `src/data/`: server-only data access layer; checks the owner, then calls `src/db/`. Pages, components, actions, and route handlers only import this (enforced by ESLint)
- `src/app/`: routes and thin Server Actions (validate → `src/data/` → invalidate owner views); everything except `/login` requires the owner session
- `src/components/`, `src/lib/`: UI and pure helpers (validation, links, owner check)
- `src/styles/tokens.css`: color tokens as `light-dark(light, dark)`; the theme (system, light, dark) is a `theme` cookie read by the root layout. Wrap always-dark areas (the Depth Gate images) in `.scheme-dark`

## Study checklist (path v2.2)

All 92 topics have curated study units (489 in total). Topic pages put the checklist before practical assessments. Checking a unit records a study dated in the browser's local calendar; unchecking removes current coverage but preserves historical studies. Notes and links can be edited in Study history. Checklist progress never grants a competency or advances a career milestone. The JSON/Markdown exports include checklist progress.

The subtopics refine each topic's existing scope and inherit its primary references. Collection details were checked against the Python Tutorial and MDN collections documentation. Codes identify study units independently of wording or order: preserve codes when changing a label, and give a new code to a new learning unit.

Before deploying this version, run `pnpm db:migrate` then `pnpm db:seed` against **each intended Neon branch**, including production. The new migration adds `study_subtopics` and `subtopic_completions`; it preserves existing studies and assessments. Deploying application code does not migrate a different database branch automatically. Set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to the same intended branch for these commands; explicit process environment variables take precedence over local env files.

## Study roadmap

`/roadmap` provides List and Map views of all 92 topics across eight tracks. The versioned display sequences and partial/parallel relations live in `src/roadmap/`; they do not change career milestone requirements. The map uses a connected branching diagram with compact title-only nodes, visible routes, and additional partial dependencies for the selected topic. List view reuses the existing owner-protected study checklist and revalidation flow.

UI preferences (view, selected topic, expanded sections and tracks) are remembered locally. New mobile sessions start in List; Map focuses on one track on mobile and up to three on desktop. No schema migration or seed is needed for this page. Existing study/ability data is read through `src/data/growth.ts`; no notes or evidence bodies are sent to the roadmap client.

Optional build-and-explain checkpoints live in `src/roadmap/checkpoints.ts`: CLI, persistent API, reliable writes, deployment/observability, and a small evaluated AI feature. Each offers a small project scope, result checks, related knowledge and two post/video ideas. The map attaches them as optional leaves; List view inserts them after their relevant topic. See [checkpoint behavior](docs/learning-roadmap-checkpoints.md). These suggestions do not create assessment or publication actions and need no migration.

AWS focus adds 14 explicit study units across existing cloud, deployment, storage and observability topics, plus an optional AWS deployment checkpoint. Select AWS under Tools to prioritize in your career profile. See [AWS study path](docs/research/aws-study-path.md) for order, scope and official sources. This is an additive catalog seed, not a schema migration.
