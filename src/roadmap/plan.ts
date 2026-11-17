import raw from "./plan-v1.json";

export type RoadmapGroup = {
  id: string;
  title: string;
  stack: string | null;
  topics: { code: string }[];
};
export type RoadmapTrack = {
  id: string;
  title: string;
  groups: RoadmapGroup[];
};
export const ROADMAP_TRACKS: RoadmapTrack[] = raw.tracks;
export const LOCATION = new Map(
  ROADMAP_TRACKS.flatMap((track) =>
    track.groups.flatMap((group) =>
      group.topics.map(
        (topic, order) =>
          [
            topic.code,
            { trackId: track.id, groupId: group.id, order },
          ] as const,
      ),
    ),
  ),
);

export type RoadmapRelation = {
  from: string;
  to: string;
  kind: "base" | "conditional" | "parallel";
  note: string;
};
const base = (from: string, to: string, note: string): RoadmapRelation => ({
  from: `topic.${from}`,
  to: `topic.${to}`,
  kind: "base",
  note,
});
const conditional = (
  from: string,
  to: string,
  note: string,
): RoadmapRelation => ({ ...base(from, to, note), kind: "conditional" });
const parallel = (from: string, to: string, note: string): RoadmapRelation => ({
  ...base(from, to, note),
  kind: "parallel",
});
/** Relations describe entry knowledge, never a requirement to complete another topic. */
export const ROADMAP_RELATIONS: RoadmapRelation[] = [
  base(
    "problem-solving",
    "memory",
    "Start with variables and functions; recursion can wait.",
  ),
  base(
    "problem-solving",
    "debugging",
    "A small executable program is enough to start tracing behavior.",
  ),
  base(
    "problem-solving",
    "collections",
    "Loops, functions and comparisons support collection operations.",
  ),
  base(
    "problem-solving",
    "data-correctness",
    "Types and operations provide context for dates, money and text.",
  ),
  base(
    "collections",
    "traversal",
    "Use stacks for iterative DFS, queues for BFS and sets for visited nodes.",
  ),
  base(
    "problem-solving",
    "go-modeling",
    "Learn the foundations in Go; another language is not required.",
  ),
  base(
    "go-modeling",
    "go-errors",
    "Functions, return values and packages are enough for basic errors and defer.",
  ),
  base(
    "go-modeling",
    "go-tooling",
    "Formatting and builds start immediately; tests need an observable function.",
  ),
  base(
    "go-errors",
    "go-services",
    "Basic error handling supports handlers; cancellation can be revisited later.",
  ),
  base(
    "http-basics",
    "go-services",
    "Request/response knowledge supports HTTP handlers and routing.",
  ),
  conditional(
    "sql-queries",
    "go-services",
    "SQL is needed for persistence, not for the first HTTP handler.",
  ),
  conditional(
    "go-modeling",
    "go-concurrency",
    "Types and functions support generics. Goroutines are a separate branch.",
  ),
  parallel(
    "task-lifecycle",
    "go-concurrency",
    "Introduce goroutines and task lifecycle together, without a completion cycle.",
  ),
  base(
    "problem-solving",
    "typescript-contracts",
    "Practice values, functions and objects in JavaScript first. The catalog does not yet have a separate JS basics topic.",
  ),
  base(
    "problem-solving",
    "node-async",
    "JavaScript functions and error handling come before promises and await.",
  ),
  base(
    "http-basics",
    "node-services",
    "Modules can start earlier; HTTP is needed for API endpoints.",
  ),
  conditional(
    "node-async",
    "node-services",
    "Promises and asynchronous errors support endpoints that perform I/O.",
  ),
  conditional(
    "memory",
    "node-dependencies",
    "Lockfiles start with the first package; references and lifetime help with later memory diagnosis.",
  ),
  base(
    "problem-solving",
    "python-basics",
    "Practice the foundations in Python if it is your primary language.",
  ),
  base(
    "python-basics",
    "python-services",
    "Environments start early; functions support tests.",
  ),
  conditional(
    "http-basics",
    "python-services",
    "HTTP supports API clients/endpoints, not virtual environment setup.",
  ),
  base(
    "python-basics",
    "python-data",
    "Collections, modules and file handling support JSON/CSV and iterators.",
  ),
  parallel(
    "shell",
    "git-changes",
    "Terminal use and the first commits can advance together; a Git UI also works.",
  ),
  base(
    "git-changes",
    "git-collaboration",
    "Commits, branches and history support merges and reviews.",
  ),
  base(
    "git-changes",
    "git-release",
    "References and history support recovery; bisect needs a reproducible check.",
  ),
  base(
    "shell",
    "processes",
    "Run commands before inspecting processes, ports and configuration.",
  ),
  base(
    "processes",
    "runtime-operations",
    "Process lifecycle and logs support signals and service diagnosis.",
  ),
  base(
    "problem-solving",
    "cohesion",
    "Naming and responsibilities start with small functions.",
  ),
  base(
    "problem-solving",
    "test-behavior",
    "An observable function or rule is enough for the first test.",
  ),
  base(
    "cohesion",
    "boundaries",
    "Contracts and one external effect provide a concrete boundary to separate.",
  ),
  base(
    "test-behavior",
    "test-isolation",
    "Assertions and observable behavior come before controlling time or I/O.",
  ),
  parallel(
    "test-isolation",
    "boundaries",
    "Both build on contracts and external effects; neither needs the other completed.",
  ),
  base(
    "test-behavior",
    "refactoring",
    "Protect behavior before changing structure; start with small refactors.",
  ),
  base(
    "test-behavior",
    "test-integration",
    "Use the base of the particular integration you are testing.",
  ),
  conditional(
    "sql-queries",
    "test-integration",
    "SQL/modeling are needed for database tests, not every API test.",
  ),
  conditional(
    "access-control",
    "test-integration",
    "Authorization tests need the access rules being tested.",
  ),
  base(
    "requirements",
    "scope-tradeoffs",
    "A problem and acceptance criteria help define a useful slice.",
  ),
  parallel(
    "collaboration",
    "git-changes",
    "Ask for help early; reviews grow with the first changes.",
  ),
  base(
    "requirements",
    "feature-ownership",
    "Use a small delivered change to practice planning, risk and follow-through.",
  ),
  parallel(
    "technical-communication",
    "architecture-requirements",
    "Explain small decisions early; RFCs and mentoring come with context.",
  ),
  base(
    "git-changes",
    "ai-assisted-work",
    "Review diffs and retain control of generated changes; verification accompanies every change.",
  ),
  base(
    "ai-assisted-work",
    "ai-assisted-judgment",
    "Independent debugging and boundary review deepen with real changes.",
  ),
  parallel(
    "relational-modeling",
    "sql-queries",
    "Tables, keys and basic queries can be learned together, independently of HTTP.",
  ),
  base(
    "sql-queries",
    "transactions",
    "Writes and simple invariants come before atomicity and rollback; advanced isolation comes later.",
  ),
  base(
    "sql-queries",
    "query-performance",
    "Filters, ordering and joins provide queries to measure and index.",
  ),
  base(
    "sql-queries",
    "advanced-sql",
    "Joins and aggregation support CTEs and window functions.",
  ),
  conditional(
    "transactions",
    "database-concurrency",
    "Atomicity/isolation support locks and MVCC; connection pools can start with the first database-backed service.",
  ),
  base(
    "relational-modeling",
    "database-evolution",
    "Constraints and basic schema changes support early migrations and restore practice.",
  ),
  base(
    "sql-queries",
    "storage-choice",
    "A relational reference helps compare stores; Redis does not require AI.",
  ),
  parallel(
    "http-basics",
    "network-transport",
    "Client/server concepts start together; implementing TCP/TLS is not needed for a first API.",
  ),
  base(
    "http-basics",
    "api-contracts",
    "Methods, status and representations support a useful API contract.",
  ),
  base(
    "http-basics",
    "browser-http",
    "Headers and URLs support cookies, origins and caching.",
  ),
  base(
    "api-contracts",
    "api-resilience",
    "Contracts and failure behavior precede retries, rate limits and webhooks.",
  ),
  base(
    "api-contracts",
    "api-streaming",
    "Use request/response contracts before choosing a streaming protocol.",
  ),
  conditional(
    "task-lifecycle",
    "api-streaming",
    "Cancellation and asynchronous task lifetime support robust streams.",
  ),
  conditional(
    "problem-solving",
    "web-interface",
    "HTML/CSS can start without code; browser events require basic JavaScript.",
  ),
  base(
    "web-interface",
    "frontend-data",
    "A simple interface and JavaScript events support state and API calls.",
  ),
  conditional(
    "browser-http",
    "frontend-data",
    "Cookies and origins apply to session/cache isolation, not every loading state.",
  ),
  base(
    "memory",
    "task-lifecycle",
    "Functions, shared state and runtime primitives provide the entry to concurrent tasks.",
  ),
  base(
    "task-lifecycle",
    "synchronization",
    "Interleaving and shared invariants explain races and locks.",
  ),
  base(
    "task-lifecycle",
    "bounded-work",
    "Task lifetime and errors support worker limits and deadlines.",
  ),
  base(
    "http-basics",
    "remote-failures",
    "The first remote call provides context for timeouts and ambiguous failure.",
  ),
  base(
    "remote-failures",
    "consistency",
    "Ambiguous outcomes motivate deduplication, ordering and stale-read trade-offs.",
  ),
  parallel(
    "queues",
    "consistency",
    "Producer/consumer basics and redelivery can be learned together; reliable operation needs idempotency.",
  ),
  base(
    "remote-failures",
    "queues",
    "Use basic connection and failure behavior before robust message delivery.",
  ),
  conditional(
    "transactions",
    "distributed-workflows",
    "Outbox requires a local transaction; sagas and overload protection have different entry needs.",
  ),
  base(
    "queues",
    "distributed-workflows",
    "Delivery and duplicate handling support reliable workflows.",
  ),
  base(
    "consistency",
    "distributed-tradeoffs",
    "Failures and consistency provide context for coordination costs.",
  ),
  base(
    "requirements",
    "architecture-requirements",
    "Flows, constraints and desired outcomes precede evaluating designs.",
  ),
  base(
    "boundaries",
    "modular-architecture",
    "Start with responsibility and dependency direction in one service.",
  ),
  base(
    "modular-architecture",
    "service-boundaries",
    "Module contracts help weigh whether distributing a system is worthwhile.",
  ),
  base(
    "http-basics",
    "scaling",
    "A simple service and its state provide the entry; measure constraints before adding infrastructure.",
  ),
  base(
    "architecture-requirements",
    "resilient-design",
    "Critical flows and partial failures support initial failure analysis.",
  ),
  parallel(
    "input-security",
    "git-changes",
    "Secrets hygiene and safe inputs accompany the first programs.",
  ),
  base(
    "http-basics",
    "access-control",
    "Requests and resources provide context for ownership and authorization.",
  ),
  base(
    "access-control",
    "identity-providers",
    "Understand sessions first; redirects, cookies and TLS support OAuth/OIDC.",
  ),
  conditional(
    "browser-http",
    "web-security",
    "Cookies/origins support CSRF; XSS, SSRF and uploads have different bases.",
  ),
  conditional(
    "access-control",
    "data-security",
    "Classification/minimization start with the first data; tenant isolation needs ownership checks.",
  ),
  parallel(
    "input-security",
    "security-operations",
    "Dependency hygiene and threat awareness start early; incident handling deepens later.",
  ),
  base(
    "git-changes",
    "continuous-delivery",
    "A repeatable build/test and configuration support CI and deployment; Docker is optional.",
  ),
  base(
    "processes",
    "containers",
    "Files, processes and ports help explain images and container runtime.",
  ),
  base(
    "network-transport",
    "cloud-networking",
    "DNS/TLS and safe exposure accompany a real deployment.",
  ),
  base(
    "continuous-delivery",
    "infrastructure-changes",
    "Reproduce known configuration before expanding rollout strategies.",
  ),
  base(
    "debugging",
    "structured-logs",
    "Useful logs start in small programs; redact secrets from the first event.",
  ),
  base(
    "requirements",
    "service-objectives",
    "User-visible outcomes support simple indicators and objectives.",
  ),
  parallel(
    "service-objectives",
    "service-telemetry",
    "Objectives and instrumentation refine together, without requiring all tracing first.",
  ),
  base(
    "structured-logs",
    "incident-response",
    "Use impact, diagnostic signals and recovery options to investigate incidents.",
  ),
  base(
    "debugging",
    "performance-measurement",
    "A running program and representative workload are enough for a local baseline.",
  ),
  base(
    "performance-measurement",
    "performance-improvements",
    "Compare measurements before applying an intervention; only the chosen technique's bases are needed.",
  ),
  base(
    "test-behavior",
    "safe-maintenance",
    "Trace behavior, review a focused diff and verify the change.",
  ),
  base(
    "safe-maintenance",
    "system-evolution",
    "Impact and regression checks support compatibility; API/data/deploy knowledge is conditional.",
  ),
  parallel(
    "responsible-ai",
    "model-integration",
    "Data boundaries and human review accompany the first model call.",
  ),
  base(
    "http-basics",
    "model-integration",
    "HTTP/JSON and errors in one language are enough; Python, SQL and agents are not universal prerequisites.",
  ),
  base(
    "requirements",
    "ai-evaluation",
    "Write representative cases and criteria early; executing comparisons also needs model responses.",
  ),
  parallel(
    "model-integration",
    "model-operations",
    "Measure tokens, cost and bounded failures with the first calls.",
  ),
  base(
    "model-integration",
    "tool-use",
    "Schemas, validation and appropriate authorization precede tool execution.",
  ),
  base(
    "collections",
    "retrieval",
    "Search and collection concepts support retrieval; RAG also uses model context and evaluation cases.",
  ),
  parallel(
    "tool-use",
    "retrieval",
    "Tools and retrieval are alternative branches; neither universally requires the other.",
  ),
  base(
    "tool-use",
    "bounded-agents",
    "Verified tools, explicit budgets and failure cases precede greater autonomy.",
  ),
  base(
    "ai-evaluation",
    "ai-routing",
    "Compare quality against a baseline, then cost/latency; Python applies only to the Python integration part.",
  ),
];
