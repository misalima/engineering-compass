import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "node-event-loop",
  moduleId: "node-nestjs",
  title: "Node.js event loop and CPU-heavy work",
  summary: "Know the phases, and keep CPU-heavy work off the main JavaScript thread.",
  status: "researched",
  reading: `## 1. What Q3 asks, and the mental model behind it

The question has two halves. The first asks you to explain the **phases of the Node.js event loop**. The second asks what happens to a **NestJS application's responsiveness** when some code does CPU-intensive work. A strong answer connects the two: because the event loop runs your JavaScript on one thread, one long piece of synchronous work delays every other callback, including the ones that serve other HTTP requests.

The mental model that ties everything together has four layers:

1. **Your JavaScript** runs on a single main thread, one callback at a time, and each callback runs to completion.
2. **The event loop**, implemented by the C library **libuv**, decides which callback runs next. It cycles through **phases**, and each phase has its own queue of callbacks (chapters 2 and 3).
3. **Microtasks** (\`process.nextTick\` and promise callbacks) are not a phase. They run between callbacks, before the loop moves on (chapter 4).
4. **Work that happens elsewhere**: the operating system handles network I/O, and libuv's **thread pool** handles file system calls, \`dns.lookup\` and some crypto and compression work. When that work finishes, its callback is queued for the main thread (chapter 5).

Q11 already introduces this model in its chapters 6 and 7, and compares it with Go's scheduler. This topic restates what you need for Q3, then goes deeper into the parts Q3 asks about: what each phase does, how timers and immediates are ordered, how blocking shows up in latency and how to measure it, and how to move CPU work off the main thread in a NestJS service.

---

## 2. One JavaScript thread, and everything around it

### What "single-threaded" means

The Node.js guide *The Node.js Event Loop* opens with the core idea: the event loop "allows Node.js to perform non-blocking I/O operations, despite the fact that a single JavaScript thread is used by default, by offloading operations to the system kernel whenever possible."

In an interview, be precise about what is single-threaded:

- **Your JavaScript on the main thread is single-threaded.** Only one piece of JavaScript runs at any moment, and a callback, a \`.then\` handler or the body of an async function between two \`await\`s runs to completion before anything else on that thread runs. This is called **run-to-completion**.
- **The Node process is not single-threaded.** It has the libuv thread pool (4 threads by default), threads used by V8 for garbage collection and compilation, and any worker threads you create.

The practical consequence of run-to-completion: while one callback is running, nothing can interrupt it. There is no preemption of JavaScript like the asynchronous preemption Go added in Go 1.14 (see Q11, chapter 4). If that callback takes 2 seconds, every other request waits 2 seconds.

### Why this design scales for I/O

A traditional thread-per-request server gives each client its own thread. The operating system switches between threads, so one slow client does not stop the others, but each thread costs memory and context switches. Node takes the opposite approach. The guide *Don't Block the Event Loop (or the Worker Pool)* explains that Node "uses a small number of threads to handle many clients", which lets it spend more of the system's time and memory on clients instead of on thread overhead.

The price is stated in the same guide: "The fair treatment of clients is thus the responsibility of your application." The operating system will not pause a long callback to give another client a turn. Your code has to keep each callback short, or move long work elsewhere.

### Concurrency without parallelism

Node handles thousands of concurrent connections on one thread because most of the time those connections are **waiting**: for the client to send data, for a database, for another API. Waiting does not use the JavaScript thread. The loop registers interest in sockets with the operating system (epoll on Linux, kqueue on macOS, IOCP on Windows), and when a socket is ready, the corresponding callback is queued. This is concurrency: many operations in progress, interleaved on one thread. It is not parallelism of JavaScript code. Q11, chapter 1 defines the two terms, and Q11, chapter 8 walks through 10,000 concurrent HTTP calls in both Node and Go.

---

## 3. The phases of the event loop

### The diagram and what changed in Node 20

The Node guide shows this simplified order of phases:

\`\`\`text
   ┌───────────────────────────┐
┌─>│     pending callbacks     │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐
│  │       idle, prepare       │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐      ┌───────────────┐
│  │           poll            │<─────┤  incoming:    │
│  └─────────────┬─────────────┘      │  connections, │
│  ┌─────────────┴─────────────┐      │  data, etc.   │
│  │           check           │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐
│  │      close callbacks      │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐
└──┤           timers          │
   └───────────────────────────┘
\`\`\`

The guide adds a version note that is easy to miss: "Starting with libuv 1.45.0 (Node.js 20), timers are run after the poll phase in each event loop iteration. In earlier versions, timers were run before polling. To preserve backwards compatibility, libuv 1.45.0 still runs timers once before entering the event loop."

The libuv source bundled with Node 24.24.0 (libuv 1.52.1) shows exactly this. In \`uv_run\`, when the loop starts in its default mode, timers run once. Then each iteration does, in order:

1. pending callbacks
2. idle handles
3. prepare handles
4. poll for I/O (\`uv__io_poll\`), waiting up to the time until the next timer if nothing else is pending
5. pending callbacks again, at most 8 rounds, "to avoid loop starvation"
6. check handles
7. closing handles
8. update the loop's notion of the current time, then run due timers

So on Node 20 and later, **timers run at the end of each iteration**, after close callbacks, and the next iteration starts again with pending callbacks. Older diagrams and articles put timers first. Both describe the same cycle; they just start drawing it at a different point. For interviews, knowing the phases and what runs in each matters more than which one is drawn at the top, but mentioning the Node 20 change shows that you read current docs.

### Each phase

**Timers.** Runs callbacks scheduled with \`setTimeout\` and \`setInterval\` whose threshold has passed. libuv keeps timers in a min-heap ordered by expiry time. When the timers phase runs, it moves every timer that is due into a ready list and then calls them. A timer's delay is a minimum, not a guarantee: "Timers callbacks will run as early as they can be scheduled after the specified amount of time has passed; however, Operating System scheduling or the running of other callbacks may delay them."

**Pending callbacks.** Runs some I/O callbacks that were deferred to the next loop iteration, "such as types of TCP errors". The guide's example is a TCP socket that receives \`ECONNREFUSED\` while connecting, which some Unix systems report on the next iteration.

**Idle, prepare.** Used internally by libuv and Node. Node uses prepare and check handles for internal bookkeeping, for example to mark idle time for the CPU profiler. Your code does not schedule callbacks here directly.

**Poll.** The heart of the loop. It has two jobs: work out how long it may block waiting for I/O, and run the callbacks of I/O events that are ready, such as a new connection, data arriving on a socket, or a completed file read. Almost all I/O callbacks run here, except close callbacks, timer callbacks and \`setImmediate\` callbacks. If there is nothing to do, the loop can **sleep here** inside the operating system's polling call, which is why an idle Node server uses almost no CPU. The libuv source computes whether the loop may sleep: it can only sleep if there are no pending callbacks and no active idle handles. The sleep lasts at most until the next timer is due.

**Check.** Runs \`setImmediate\` callbacks, right after the poll phase. Node registers its immediate handling as a libuv check handle, and check handles run after the loop has polled for I/O.

**Close callbacks.** Runs close events. The guide says: "If a socket or handle is closed abruptly (e.g. \`socket.destroy()\`), the \`'close'\` event will be emitted in this phase. Otherwise it will be emitted via \`process.nextTick()\`."

### Queues, limits and moving on

"Each phase has a FIFO queue of callbacks to execute." When the loop enters a phase, it runs callbacks from that queue until the queue is empty or a system-dependent maximum number of callbacks has run, then moves to the next phase. The poll phase also has a hard maximum so that a flood of I/O events cannot starve the rest of the loop.

The loop exits when there is nothing left to do. "Between each run of the event loop, Node.js checks if it is waiting for any asynchronous I/O or timers and shuts down cleanly if there are not any." A pending timer, an open server socket or an unfinished file read keeps the process alive. A timer created with \`unref()\` does not: "If there is no other activity keeping the event loop running, the process may exit before the Timeout object's callback is invoked."

### Where NestJS fits

NestJS does not replace the event loop. A NestJS application runs on top of an HTTP adapter, Express by default or Fastify, which uses Node's HTTP server. Every incoming request becomes I/O callbacks on the same loop, and your controllers, guards, pipes, interceptors and services are JavaScript that runs on the main thread. So everything in this topic applies unchanged to a NestJS service: if any of that code does heavy synchronous work, the whole process stops serving other requests until it finishes.

---
## 4. Timers, immediates and microtasks: who runs first

Ordering questions are a classic way to check whether someone understands the loop. The reliable way to answer them is to know **which queue each API uses**, not to memorize outputs.

### Four kinds of deferred work

| API | Queue | When it runs |
|---|---|---|
| \`process.nextTick(fn)\` | next tick queue | After the current operation finishes, before promise microtasks (in CommonJS) and before the loop continues |
| \`Promise.then\`, \`queueMicrotask\`, continuation after \`await\` | microtask queue | After the next tick queue is drained, before the loop continues |
| \`setTimeout(fn, delay)\`, \`setInterval\` | timers | In the timers phase, once the delay has passed |
| \`setImmediate(fn)\` | check queue | In the check phase, after poll |

### \`process.nextTick\` and the microtask queue

\`process.nextTick\` "is not technically part of the event loop. Instead, the \`nextTickQueue\` will be processed after the current operation is completed, regardless of the current phase of the event loop." The process documentation adds that the queue "is fully drained after the current operation on the JavaScript stack runs to completion and before the event loop is allowed to continue."

Promise reactions (\`.then\`, \`.catch\`, \`.finally\`), \`queueMicrotask\` callbacks and the code after an \`await\` go to the **microtask queue**, which belongs to V8. Node ties the two together: "Within Node.js, every time the 'next tick queue' is drained, the microtask queue is drained immediately after."

The Node 24 source shows the mechanism. After each callback that Node runs, it calls a tick callback, \`processTicksAndRejections\`. That function runs every queued next tick callback; after each one it runs V8's microtasks; and it repeats while new next ticks or pending rejection checks appear. So a next tick callback scheduled by another next tick callback runs in the same drain.

**CommonJS vs ES modules.** Because the next tick queue is drained before the microtask queue, in CommonJS \`process.nextTick\` callbacks run before promise callbacks. ES modules are evaluated as part of the microtask queue, so at the top level of an ES module, promise callbacks scheduled there run before \`process.nextTick\` callbacks. Measured on this machine with Node 24.24.0:

\`\`\`js
// order.cjs (CommonJS)
const log = [];
setTimeout(() => log.push('timeout'), 0);
setImmediate(() => log.push('immediate'));
process.nextTick(() => log.push('nextTick'));
Promise.resolve().then(() => log.push('promise'));
queueMicrotask(() => log.push('queueMicrotask'));
log.push('sync');
setTimeout(() => console.log(log.join(' -> ')), 50);
\`\`\`

\`\`\`text
order.cjs: sync -> nextTick -> promise -> queueMicrotask -> immediate -> timeout
order.cjs: sync -> nextTick -> promise -> queueMicrotask -> timeout -> immediate
order.mjs: sync -> promise -> queueMicrotask -> nextTick -> immediate -> timeout
\`\`\`

The same file saved as \`order.mjs\` prints promise and \`queueMicrotask\` before \`nextTick\`. The relative order of \`timeout\` and \`immediate\` in the main module varied between runs, which is explained below.

**Legacy status.** Since Node 22.7.0 (and 20.18.0), \`process.nextTick\` is marked "Stability: 3 - Legacy: Use \`queueMicrotask()\` instead." Legacy does not mean deprecated: Node's stability index describes legacy features as unlikely to be removed and still covered by semantic versioning guarantees, although they are no longer actively maintained and alternatives exist. \`process.nextTick\` remains supported and is not slated for removal. The docs recommend \`queueMicrotask\` "for most userland use cases" because it is portable across JavaScript platforms. \`process.nextTick\` still works and still runs first in CommonJS, and a lot of existing code and libraries use it, so you still need to know its ordering.

### \`await\` and microtasks

An async function runs synchronously until its first \`await\`. At an \`await\`, it suspends and returns a promise to its caller, and the code after the \`await\` is scheduled as a microtask once the awaited promise settles. The V8 blog article *Faster async functions and promises* describes this: \`await\` wraps the value in a promise, attaches handlers that resume the function, and suspends the function, returning control to the caller.

Measured on this machine, CommonJS:

\`\`\`js
const log = [];
async function f() { log.push('f start'); await null; log.push('f after await'); }
f();
log.push('after f()');
Promise.resolve().then(() => log.push('promise'));
process.nextTick(() => log.push('nextTick'));
setTimeout(() => console.log(log.join(' -> ')), 10);
// f start -> after f() -> nextTick -> f after await -> promise
\`\`\`

\`f start\` runs before \`after f()\`, because calling an async function runs it up to the first \`await\`. The continuation \`f after await\` is a microtask, so in CommonJS it runs after the next tick callback and before the promise callback that was scheduled after \`f()\` returned. In the ES module version the order was \`f start -> after f() -> f after await -> promise -> nextTick\`.

The same article explains a detail that matters when you reason about ordering: since an optimization shipped in V8 7.2, \`await\` on a promise that is already fulfilled resumes after fewer microtask ticks than the original specification required, because the engine no longer creates an extra wrapper promise for that case. Do not rely on the exact number of microtask ticks between an \`await\` and unrelated promise callbacks; rely on the rule that all microtasks run before the loop continues to timers, I/O or immediates.

### Node 11: microtasks between timers

Before Node 11, Node ran all the timer callbacks that were due in one pass and only then drained next ticks and microtasks. The Node 11.0.0 release notes list the change: "nextTick queue will be run after each immediate and timer." Since Node 11, the queues are drained after **each** timer and **each** immediate callback, which matches browser behavior.

The Node 24 timers source still does this. In \`processImmediate\`, before running each immediate except the first, it calls \`runNextTicks()\`. In \`listOnTimeout\`, before each timer callback except the first of a list, it also calls \`runNextTicks()\`.

\`\`\`js
for (const n of [1, 2]) {
  setTimeout(() => {
    console.log('t' + n);
    Promise.resolve().then(() => console.log('p' + n));
  }, 0);
}
for (const n of [1, 2]) {
  setImmediate(() => {
    console.log('i' + n);
    process.nextTick(() => console.log('n' + n));
  });
}
// Node 24.24.0, measured: t1, p1, t2, p2, i1, n1, i2, n2
// (the timer group and the immediate group can swap places in the main module)
\`\`\`

Before Node 11 the output would have been \`t1, t2, p1, p2\` and \`i1, i2, n1, n2\`. Q11, chapter 6 covers this change with the same example.

### \`setImmediate\` vs \`setTimeout(fn, 0)\`

- \`setImmediate(fn)\` "is designed to execute a script once the current poll phase completes." It runs in the check phase.
- \`setTimeout(fn, 0)\` runs in the timers phase. A delay smaller than 1 is clamped: "When \`delay\` is larger than \`2147483647\` or less than \`1\` or \`NaN\`, the \`delay\` will be set to \`1\`." So \`setTimeout(fn, 0)\` behaves like \`setTimeout(fn, 1)\`.

**In the main module**, the order is not guaranteed. If the process takes more than about 1 ms to start before the loop reaches the timers, the timer is already due and may run first; if startup is faster, the loop can reach the check phase first. The guide shows both outputs for the same script. On this machine, repeated runs of the ordering script above printed both orders. Treat the main-module order as non-deterministic.

**Inside an I/O callback**, \`setImmediate\` always runs first. The callback runs in the poll phase, and the loop goes from poll to check before it reaches timers again. Measured on this machine, three runs:

\`\`\`js
const fs = require('node:fs');
fs.readFile(__filename, () => {
  const log = [];
  setTimeout(() => log.push('timeout'), 0);
  setImmediate(() => log.push('immediate'));
  process.nextTick(() => log.push('nextTick'));
  Promise.resolve().then(() => log.push('promise'));
  setImmediate(() => setTimeout(() => console.log('inside I/O callback:', log.join(' -> ')), 20));
});
// inside I/O callback: nextTick -> promise -> immediate -> timeout
\`\`\`

The guide adds that the advantage of \`setImmediate\` over \`setTimeout\` is that it "will always be executed before any timers if scheduled within an I/O cycle, independently of how many timers are present."

### Immediates scheduled by immediates

The timers documentation says: "The entire callback queue is processed every event loop iteration. If an immediate timer is queued from inside an executing callback, that timer will not be triggered until the next event loop iteration." Measured on this machine:

\`\`\`js
const log = [];
setImmediate(() => { log.push('a'); setImmediate(() => log.push('a2')); });
setImmediate(() => log.push('b'));
setImmediate(() => setTimeout(() => console.log(log.join(' -> ')), 10));
// a -> b -> a2
\`\`\`

\`a2\` waits for the next iteration even though \`b\` was already queued. This matters for partitioning (chapter 9): a chain of \`setImmediate\` calls gives the rest of the loop a chance to run between slices.

### Starvation by microtasks

Because the next tick queue and the microtask queue are drained completely, including callbacks added during the drain, a recursive \`process.nextTick\` or a recursive promise chain can keep the loop from ever reaching the poll phase. The guide warns that this "allows you to 'starve' your I/O". A recursive \`setImmediate\` does not have this problem, because immediates scheduled during the check phase wait for the next iteration, and I/O and timers get their turn in between.

Measured on this machine, each version kept scheduling itself for 500 ms, while a 10 ms timer and a \`setImmediate\` were pending:

| Recursive scheduling with | 10 ms timer fired after | \`setImmediate\` fired after | Callbacks run |
|---|---|---|---|
| \`process.nextTick\` | 500 ms | 505 ms | about 4.4 million |
| \`Promise.resolve().then\` | 500 ms | 505 ms | about 5.9 million |
| \`setImmediate\` | 10 ms | 0 ms | 1,455 |

The recursive \`setImmediate\` version let the timer fire on time, and ran far fewer callbacks because each one waits for a new loop iteration.

### Why \`process.nextTick\` exists

The guide explains the original purpose: an API should be consistently asynchronous. If a function sometimes calls its callback synchronously and sometimes asynchronously, the caller cannot know whether code after the call has run yet. Deferring the callback with \`process.nextTick\` makes it run after the current code finishes, but before any I/O. Node itself uses this for events such as \`'listening'\` on a server, so that user code has time to attach listeners.

The names are confusing, and the guide admits it: "\`process.nextTick()\` fires immediately on the same phase" while "\`setImmediate()\` fires on the following iteration or 'tick' of the event loop", and "the names should be swapped". The guide recommends \`setImmediate()\` "in all cases because it's easier to reason about", and the process docs now recommend \`queueMicrotask()\` over \`process.nextTick()\`.

---
## 5. Where the work happens: kernel, thread pool and main thread

When a callback starts an asynchronous operation, the work itself does not run on the JavaScript thread. Where it runs depends on the kind of operation.

### Network I/O: the operating system

Sockets are non-blocking. libuv asks the operating system to watch them and reports when they are ready. The libuv design overview says: "libuv uses a thread pool to make asynchronous file I/O operations possible, but network I/O is always performed in a single thread, each loop's thread." So an HTTP request to another service, a Postgres query over TCP or a Redis command does not occupy a thread pool thread while it waits. The callback runs on the main thread when the response arrives.

### File system, DNS lookups, crypto and zlib: the thread pool

Some operations have no portable non-blocking operating system API, and some are CPU-heavy by nature. libuv runs them on its thread pool. The *Don't Block the Event Loop* guide lists the Node APIs that use it:

- **I/O-intensive:** \`dns.lookup()\` and \`dns.lookupService()\`; all file system APIs except \`fs.FSWatcher()\` and the explicitly synchronous ones.
- **CPU-intensive:** \`crypto.pbkdf2()\`, \`crypto.scrypt()\`, \`crypto.randomBytes()\`, \`crypto.randomFill()\`, \`crypto.generateKeyPair()\`; all zlib APIs except the explicitly synchronous ones.

Note the DNS distinction: \`dns.lookup\` uses the operating system's \`getaddrinfo\` on the thread pool, while \`dns.resolve*\` uses the c-ares resolver over the network and does not use the pool (see Q11, chapter 6).

The pool has **4 threads by default**. The libuv thread pool documentation says the size "can be changed at startup time by setting the \`UV_THREADPOOL_SIZE\` environment variable to any value (the absolute maximum is 1024)". The Node CLI docs warn that setting \`process.env.UV_THREADPOOL_SIZE\` inside the process "is not guaranteed to work as the threadpool would have been created as part of the runtime initialisation much before user code is run." Set it in the environment before starting Node. The pool is also global: libuv says it is "shared across all event loops", which includes worker threads in the same process.

When all pool threads are busy, new tasks wait in the pool's queue. Measured on this machine (8 logical cores), starting four asynchronous \`pbkdf2\` calls of about 520 ms each, plus one \`fs.readFile\` and one \`dns.lookup('localhost')\`:

| \`UV_THREADPOOL_SIZE\` | \`pbkdf2\` completions | \`dns.lookup\` done | \`fs.readFile\` done |
|---|---|---|---|
| 1 | 519, 1034, 1547, 2060 ms | 2064 ms | 2065 ms |
| 4 (default) | 538 to 613 ms | 548 ms | 549 ms |
| 8 | 542 to 801 ms (8 hashes) | 546 ms | 546 ms |

With the default pool, the four hashes ran in parallel and the file read and DNS lookup finished at about the same time. With one pool thread, everything ran one after another, and the file read and DNS lookup waited behind all four hashes. This is why the guide's title says "Don't Block the Event Loop **(or the Worker Pool)**": heavy crypto on the pool does not block HTTP handling directly, but it delays file reads and \`dns.lookup\`, and Node's HTTP client uses \`dns.lookup\` by default when opening a new connection to a hostname.

### Synchronous APIs: the main thread

The synchronous versions, such as \`fs.readFileSync\`, \`crypto.pbkdf2Sync\`, \`zlib.inflateSync\` or \`child_process.execSync\`, run on the main thread and block it until they finish. The guide lists them as APIs to avoid in a server. Measured on this machine, one \`pbkdf2Sync\` with the same parameters took about 521 ms, and four in a row took about 2058 ms, all on the main thread.

---

## 6. How CPU-intensive work affects responsiveness

### What counts as blocking

A callback blocks the event loop when it runs long synchronous JavaScript or a long synchronous native call on the main thread. Common examples:

- **Hashing or encryption with synchronous APIs**, such as \`crypto.pbkdf2Sync\` or \`crypto.randomBytes\` (synchronous version). Password hashing is deliberately slow.
- **Parsing or serializing huge JSON.** \`JSON.parse\` and \`JSON.stringify\` are O(n) in the input size, but "for large \`n\` they can take surprisingly long".
- **Catastrophic regular expressions (ReDoS).** Some patterns take exponential time on certain inputs, for example patterns with nested quantifiers such as \`(a+)+\`.
- **Long loops over large arrays**, sorting large collections, image or document processing written in JavaScript.
- **Synchronous I/O**, such as \`fs.readFileSync\` in a request handler, or \`execSync\`.
- **Synchronous CPU work hidden behind \`await\`.** \`await\` does not move work to another thread (see below).

### Measured: one slow request delays everyone

To measure the effect, a small HTTP server was started in one process and a separate client process sent requests to it. The \`/block\` handler did about 2 seconds of CPU work, and 100 ms later the client sent three \`/health\` requests. The server also recorded \`monitorEventLoopDelay\` and event loop utilization (chapter 7). Measured on this machine with Node 24.24.0:

| \`/block\` implementation | \`/block\` response | \`/health\` responses | Max event loop delay |
|---|---|---|---|
| Synchronous busy loop on the main thread | 2003 ms | **1903 ms**, 1 ms, 1 ms | 2002.8 ms |
| \`await Promise.resolve(busyLoop())\` | 2003 ms | **1903 ms**, 1 ms, 1 ms | 2008 ms |
| Same busy loop in a worker thread | 2038 ms | 2 ms, 2 ms, 1 ms | 15.8 ms |
| Busy loop split into 5 ms slices with \`setImmediate\` | 2003 ms | 3 ms, 10 ms, 5 ms | 14 ms |
| Asynchronous \`crypto.pbkdf2\` on the thread pool | 1574 ms | 2 ms, 5 ms, 7 ms | 15.9 ms |

The first \`/health\` request arrived while \`/block\` was still running. With the synchronous loop it waited about 1.9 seconds, the remaining blocking time. The next two \`/health\` requests were fast because the blocking work had finished. With the work in a worker thread, partitioned, or on the thread pool, every \`/health\` response came back within a few milliseconds.

The second row is the important trap: **\`await\` does not make synchronous work asynchronous**. The busy loop runs before \`Promise.resolve\` is even called, on the main thread, so the result is identical to the synchronous version.

A measurement trap of its own: if the client runs in the **same process** as the server, the client cannot send its \`/health\` request while the server blocks, because they share the event loop. In that setup the \`/health\` timings looked normal even for the blocking version, because the requests were only sent after the block ended. Use a separate process for the client.

### Latency, throughput and fairness

The effect on a NestJS application shows up in three ways:

- **Latency.** Every request that arrives during the blocking work waits for it, so p99 latency jumps even if the average looks fine.
- **Throughput.** While the thread runs one client's CPU work, it serves nobody else, so requests per second drop.
- **Health checks and timeouts.** Load balancer health checks, readiness probes and client timeouts can fail while the loop is blocked, even though the process is alive and working hard. A blocked process can be restarted by an orchestrator that thinks it is dead.

### Security: denial of service

The guide frames blocking as a security issue as well as a performance issue: "If it is possible that for certain input one of your threads might block, a malicious client could submit this 'evil input', make your threads block, and keep them from working on other clients. This would be a Denial of Service attack."

Two examples from the guide and measurements on this machine:

**JSON.** The cost grows with size. Measured on this machine:

| JSON size | \`JSON.stringify\` | \`JSON.parse\` |
|---|---|---|
| about 1.2 MiB | 8 ms | 5 ms |
| about 6.4 MiB | 33 ms | 27 ms |
| about 26 MiB | 172 ms | 114 ms |

A 26 MiB body already costs more than 100 ms of blocked loop per parse. The first line of defense is limiting body size, for example with the body parser limit in Express or Fastify.

**ReDoS.** The guide's example pattern \`/(\\/.+)+$/\` has a nested quantifier. A simpler pattern with the same shape, \`/^(a+)+$/\`, shows the exponential growth. Measured on this machine with inputs of \`a\` characters followed by \`!\`, which forces the match to fail:

| Input length | \`/^(a+)+$/\` | \`/^a+$/\` |
|---|---|---|
| 10 | 0.1 ms | |
| 15 | 0.2 ms | |
| 20 | 6.2 ms | |
| 22 | 24.6 ms | |
| 24 | 97.8 ms | 0.071 ms |

Each two extra characters roughly quadrupled the time. The guide's rules of thumb: avoid nested quantifiers like \`(a+)*\`, avoid ORs with overlapping clauses like \`(a|a)*\`, avoid backreferences, and use \`indexOf\` for simple substring checks. It also notes that the exponential behavior "is triggered when there is a mismatch but Node.js can't be certain until it tries many paths". Bounding input length limits the damage even when a pattern is vulnerable.

### Where CPU work hides in a NestJS app

In a NestJS service, heavy work is not always in the controller body. It can be in:

- a **pipe** that transforms or validates a large payload;
- a **guard** or **interceptor** that runs for every request;
- a **service** that hashes, compresses, parses or generates documents;
- a **BullMQ processor** that runs in the same process as the HTTP server (chapter 9);
- serialization of very large responses.

The event loop does not care which layer the code is in. Any synchronous work on the main thread delays everything else.

---
## 7. Detecting a blocked event loop

### \`monitorEventLoopDelay\`

\`perf_hooks.monitorEventLoopDelay()\` "creates a histogram object that samples and reports the event loop delay over time. The delays will be reported in nanoseconds." By default it samples with a timer at the configured \`resolution\`, 10 ms by default. If the loop is blocked, that timer fires late, and the lateness is recorded as delay.

\`\`\`js
import { monitorEventLoopDelay } from 'node:perf_hooks';

const h = monitorEventLoopDelay({ resolution: 10 });
h.enable();

setInterval(() => {
  console.log({
    p50: h.percentile(50) / 1e6,
    p99: h.percentile(99) / 1e6,
    max: h.max / 1e6,
  });
  h.reset();
}, 10_000).unref();
\`\`\`

In the measurements in chapter 6, the maximum delay was about 2003 ms for the blocking versions and between 14 and 16 ms for the non-blocking versions, close to the 10 ms sampling resolution. In production, export the percentiles periodically and reset, so each report covers a recent window. Two practical notes:

- The histogram includes the sampling resolution in its baseline, so an idle loop reports values around the resolution, not zero. Compare against your own idle baseline.
- Do not call \`h.reset()\` right before the work you want to measure; you would erase the samples that show the delay.

### Event loop utilization

\`perf_hooks.eventLoopUtilization()\` returns the cumulative time the loop has been idle and active, and a \`utilization\` ratio. The docs define it as "the percentage of time the event loop has spent outside the event loop's event provider (e.g. \`epoll_wait\`)", and note that it "is similar to CPU utilization, except that it only measures event loop statistics and not CPU usage". Their example calls \`spawnSync('sleep', 5)\` and gets a utilization of 1, "because the call to \`child_process.spawnSync()\` blocks the event loop from proceeding", even though the CPU is mostly idle.

Pass an earlier result to get the utilization for an interval: \`eventLoopUtilization(previous)\`. In the chapter 6 measurements, utilization over the test was about 0.93 to 0.95 when the main thread ran the busy loop, about 0.96 when the work was partitioned into slices on the main thread, and below 0.02 when the work ran in a worker thread or on the thread pool. Utilization tells you how busy the loop is; delay tells you how long callbacks had to wait. A loop that is busy with many small callbacks has high utilization but low delay, while one long callback produces both.

### Other signals

- **Latency percentiles per route.** If p99 rises for cheap endpoints such as \`/health\` at the same time as expensive endpoints are called, suspect blocking.
- **CPU profiling.** A CPU profile of the process shows which functions occupy the main thread. The \`--cpu-prof\` flag or the inspector can produce one.
- **Clinic.js Doctor** combines event loop delay, CPU usage and other metrics and suggests likely causes, including a blocked event loop.

### Finding the cause in code

Once you know the loop is blocked, look for the patterns in chapter 6: synchronous APIs with \`Sync\` in the name, \`JSON.parse\` or \`JSON.stringify\` on large data, regular expressions on user input, loops over unbounded collections, and CPU work inside BullMQ processors that share the process. Check whether the input size is controlled by the client, because that turns a performance problem into a denial-of-service risk.

---

## 8. Errors across asynchronous boundaries

Errors are part of event loop behavior because a rejected promise is reported later, as part of the microtask and next tick processing, not at the line that created it.

### \`try/catch\` does not catch a promise you did not await

\`\`\`js
async function boom() { throw new Error('boom'); }
try {
  boom(); // returns a rejected promise; nothing is awaited
} catch (e) {
  console.log('caught', e.message); // never runs
}
\`\`\`

Measured on this machine, the \`catch\` block never ran and the process exited with code 1 and an unhandled rejection error. \`await boom()\` inside the \`try\`, or returning the promise to a caller that handles it, fixes it.

### Unhandled rejections since Node 15

The CLI documentation describes \`--unhandled-rejections=mode\`. In \`throw\` mode, the default, Node emits \`unhandledRejection\`, and "if this hook is not set, raise the unhandled rejection as an uncaught exception". The Node 15.0.0 release notes record the change: "As of Node.js 15, the default mode for \`unhandledRejection\` is changed to \`throw\` (from \`warn\`)." Before Node 15, the default printed a warning and kept running.

Measured on this machine with Node 24.24.0:

| Case | Result |
|---|---|
| Rejected promise with no handler, default mode | Error printed, exit code 1, a timer scheduled for 10 ms never ran |
| Same, with \`--unhandled-rejections=warn\` | Warning printed, timer ran, exit code 0 |
| Same, with a \`process.on('unhandledRejection')\` listener | Listener ran, timer ran, process stayed alive |
| Handler attached in a \`queueMicrotask\`, a \`nextTick\`, or after \`await null\` | Treated as handled, no error |
| Handler attached in a \`setTimeout\` | Unhandled rejection, exit code 1 |

The last two rows show the timing rule. Node does not decide immediately whether a rejection is unhandled. It records the rejection and checks it while processing ticks and rejections. The Node source keeps pending rejections and processes them from \`processTicksAndRejections\`. A handler attached before that check, for example in a microtask or after an \`await\`, counts as handled. A handler attached later, in a timer, is too late: the rejection has already been reported.

### Floating promises in handlers

\`\`\`js
async function save() { throw new Error('db down'); }

async function handler() {
  save(); // missing await: the rejection is not connected to handler's promise
  return 'ok';
}
handler().then((r) => console.log('handler returned', r));
// measured: handler returned ok, then the process crashed with "Error: db down"
\`\`\`

The handler returned \`'ok'\`, and then the process crashed because of the unhandled rejection from \`save()\`. In a server this is dangerous twice: the request appears to succeed, and the process can exit. Always \`await\` or return promises, or explicitly attach a \`.catch\` if the work is intentionally fire-and-forget.

In NestJS, an exception thrown inside an async handler or service that the framework awaits is caught by Nest's exception handling and turned into an error response. A floating promise is not awaited by the framework, so its rejection bypasses that handling. The practical rule is the same: every promise created in request handling should be awaited, returned, or explicitly handled.

---
## 9. Keeping the event loop responsive

The *Don't Block the Event Loop* guide gives two strategies for complex calculations: **partitioning** and **offloading**.

### Partitioning: yield between slices

Partitioning splits a long computation into small pieces and schedules each piece asynchronously, so other callbacks run in between. The guide's example computes an average by processing one element per \`setImmediate\`:

\`\`\`js
function asyncAvg(n, avgCB) {
  let sum = 0;
  function help(i, cb) {
    sum += i;
    if (i === n) { cb(sum); return; }
    setImmediate(help.bind(null, i + 1, cb));
  }
  help(1, function (sum) { avgCB(sum / n); });
}
\`\`\`

In the chapter 6 measurement, splitting 2 seconds of work into 5 ms slices scheduled with \`setImmediate\` kept \`/health\` responses between 3 and 10 ms, and the maximum event loop delay at 14 ms. The total time for \`/block\` stayed about 2 seconds, because the work still ran on the main thread.

Use \`setImmediate\` or \`setTimeout\` for the slices, not \`process.nextTick\` or promises: as chapter 4 showed, microtasks are drained completely before the loop continues, so yielding with them does not let I/O run.

The guide limits the usefulness of partitioning: "If you need to do something more complex, partitioning is not a good option. This is because partitioning uses only the Event Loop, and you won't benefit from multiple cores almost certainly available on your machine." It fits simple loops over long arrays, not heavy computation.

### Bounding the input

Before moving work anywhere, limit how much work a client can ask for. The guide suggests "bounding the input and rejecting inputs that are too long", so that even an expensive callback has a known worst case. Body size limits, pagination limits, maximum array lengths in DTOs and timeouts are all forms of this.

NestJS uses Express as its default HTTP platform and registers the JSON body parser automatically. Its default \`limit\` is \`'100kb'\`. You can change that limit on a \`NestExpressApplication\` with \`app.useBodyParser('json', { limit: '10mb' })\`. The \`bodyParser\` option of \`NestFactory.create()\` enables or disables the built-in parser: \`NestFactory.create(AppModule, { bodyParser: false })\` turns it off so you can register your own. Raising the limit carelessly lets a client send a huge body that \`JSON.parse\` processes synchronously on the main thread, blocking every other request.

### Offloading to worker threads

\`worker_threads\` "enables the use of threads that execute JavaScript in parallel". Each worker has its own V8 isolate, event loop and memory. The docs say workers "are useful for performing CPU-intensive JavaScript operations. They do not help much with I/O-intensive work."

\`\`\`js
// cpu-task.mjs
import { parentPort, workerData } from 'node:worker_threads';

function busy(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {}
}
busy(workerData.ms);
parentPort.postMessage('done');
\`\`\`

\`\`\`js
// run-in-worker.mjs
import { Worker } from 'node:worker_threads';

export function runInWorker(ms) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./cpu-task.mjs', import.meta.url), {
      workerData: { ms },
      resourceLimits: { maxOldGenerationSizeMb: 512 },
    });
    const timeout = setTimeout(() => worker.terminate(), 10_000);
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      clearTimeout(timeout);
      if (code !== 0) reject(new Error('worker stopped with exit code ' + code));
    });
  });
}
\`\`\`

Points to know:

- **Cost of creating a worker.** Measured on this machine, creating a new worker and waiting for its \`'online'\` event took about 24 to 38 ms. A round trip to an already running worker took well under 1 ms. Creating a worker per request adds that startup cost and memory for a new isolate, so for frequent tasks use a **pool of workers** that stay alive and receive tasks through messages.
- **Communication cost.** Messages are copied with the structured clone algorithm unless you transfer ownership of an \`ArrayBuffer\`. Large payloads cost time and memory to copy.
- **Limits.** \`resourceLimits\` caps the worker's JavaScript heap, for example \`maxOldGenerationSizeMb\`. The docs say "Reaching these limits leads to termination of the \`Worker\` instance" and that the limits "only affect the JS engine, and no external data, including no \`ArrayBuffer\`s". \`worker.terminate()\` stops the worker and returns a promise that resolves with the exit code.
- **Pool size.** A CPU-bound worker only progresses while it runs on a core. The guide notes that with 4 logical cores and 5 CPU-bound workers, one cannot make progress. \`os.availableParallelism()\` estimates the available parallelism.

Q11, chapter 7 covers worker threads, their limits and pool sizing in more detail.

### Offloading to the libuv thread pool

If the heavy work is already available as an asynchronous Node API, such as \`crypto.pbkdf2\`, \`crypto.scrypt\` or zlib compression, calling the asynchronous version moves it to the thread pool without extra code. In the chapter 6 measurement, asynchronous \`pbkdf2\` kept \`/health\` fast. Remember that the pool is shared with file system and \`dns.lookup\` work (chapter 5).

### Multiple processes: cluster and child processes

The \`cluster\` module runs several Node processes that share a server port. The default scheduling on all platforms except Windows is round-robin: the primary accepts connections and distributes them to workers. Each worker process has its own event loop, so a blocked worker does not block the others, and a crash in one worker does not kill the others. The costs are more memory and no shared in-memory state, so caches and sessions need Redis or a database. In containers, running one process per container and scaling with replicas is a common alternative.

\`child_process\` runs separate processes, useful for external programs or isolated jobs. The guide warns against creating a child process per client, because requests can arrive faster than processes can be created.

Cluster helps with availability and uses more cores for request handling, but it does not make one CPU-heavy request fast, and a blocked worker still delays the requests assigned to it. For CPU-heavy tasks, worker threads or a queue are usually the more direct answer.

### Queues: BullMQ

A queue moves heavy work **out of the request path**:

1. The HTTP handler adds a job to a BullMQ queue in Redis and returns quickly, for example \`202 Accepted\` with a job id.
2. A worker picks up the job and does the work.
3. The client polls for the result, or receives it through server-sent events or a WebSocket.

The key nuance, also explained in Q11, chapter 7: **BullMQ does not automatically move CPU work off the event loop.** A BullMQ processor is JavaScript. If the BullMQ worker runs in the same process as the HTTP server, a CPU-heavy job blocks the same event loop that serves HTTP requests. The BullMQ documentation on sandboxed processors describes another consequence: CPU-heavy processors "will inevitably keep the NodeJS event loop busy, which prevents BullMQ from doing job bookkeeping such as extending job locks, ultimately leading to 'stalled' jobs." Sandboxed processors run the processor in a separate process, or, since BullMQ 3.13.0, in a worker thread with \`useWorkerThreads: true\`.

Options that really isolate CPU work:

- Run BullMQ workers in a **separate process or deployment**, so blocking the worker does not block HTTP.
- Use **sandboxed processors**.
- Do the CPU work in a **worker thread** started from the processor.
- Move the work to a service in a language with cheap parallelism, such as **Go**.

Queues add retries, persistence and rate limiting, which worker threads alone do not provide. The trade-off is eventual consistency: the client does not get the result in the same response, and jobs must be safe to retry.

### Choosing

| Situation | Good fit |
|---|---|
| Short CPU work, simple loop over many items | Partition with \`setImmediate\`, and bound the input |
| CPU-heavy work that must finish within the request | Worker thread pool, or an async thread pool API such as \`crypto.pbkdf2\` |
| CPU-heavy work that can finish later | BullMQ job processed by a separate worker process, optionally using a worker thread |
| Many CPU-heavy jobs, or heavy parallelism needed | Separate service, for example in Go |
| Use all cores for request handling, isolate crashes | Cluster or multiple container replicas |

---

## 10. Request context on one thread: \`AsyncLocalStorage\`

Because one thread interleaves many requests, you cannot store per-request data such as a request id in a module-level variable: another request can overwrite it while the first one waits at an \`await\`. \`AsyncLocalStorage\` solves this. The docs describe it as a way "to associate state and propagate it throughout callbacks and promise chains", "similar to thread-local storage in other languages". It became stable in Node 16.4.0.

\`\`\`js
import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';

const als = new AsyncLocalStorage();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function service() {
  await sleep(Math.random() * 30);
  await Promise.resolve();
  return als.getStore()?.requestId;
}

const server = http.createServer((req, res) => {
  const requestId = new URL(req.url, 'http://x').searchParams.get('id');
  als.run({ requestId }, async () => {
    const seen = await service();
    res.end(JSON.stringify({ requestId, seen }));
  });
}).listen(0);
const port = server.address().port;
const ids = ['a', 'b', 'c', 'd', 'e'];
const results = await Promise.all(ids.map(async (id) =>
  (await fetch(\`http://127.0.0.1:\${port}/?id=\${id}\`)).json()));
console.log(results.map((r) => \`\${r.requestId}:\${r.seen}\`).join(' '));
server.close();
\`\`\`

Measured on this machine, five concurrent requests with ids \`a\` to \`e\` each saw their own id inside \`service\` after several \`await\`s: \`a:a b:b c:c d:d e:e\`. The same test with a module-level variable \`current\` gave \`a:e b:e c:e d:e e:e\`: every request saw the id of the last request that started.

Practical notes:

- Prefer \`run(store, callback)\` over \`enterWith(store)\`. The docs mark \`enterWith\` as experimental and warn that its context "will continue for the entire synchronous execution", so later handlers can see it too.
- Context can be lost with some callback-based or custom thenable APIs. The docs suggest \`util.promisify()\` for callback APIs, or \`AsyncResource\` to bind a callback to the right context.
- This is the usual basis for request ids in structured logs, which connects to the production readiness topic (Q14).

---
## 11. Bridge to your experience: PDF extraction at EDGE

At EDGE Innovation Center (UFAL), you work with NestJS, BullMQ and Redis, and you implemented PDF text extraction in a worker thread, off the event loop, with time and memory limits, as part of a BullMQ job, so a CPU-heavy PDF wouldn't block the rest of the process. In the PDF text extractor, each call creates a worker with a heap limit through \`resourceLimits.maxOldGenerationSizeMb\`. The document-processing use case passes \`AbortSignal.timeout(...)\`, and when that signal aborts the adapter calls \`worker.terminate()\`; it also terminates the worker in \`finally\`, so no thread is left behind. A BullMQ processor calls that use case, which then calls the extractor.

How to connect this to Q3:

- **The problem.** Extracting text from a PDF is CPU work. If it ran synchronously on the main thread of a process that also serves HTTP, other requests would wait, as the \`/health\` measurement in chapter 6 shows.
- **The worker thread.** Running the extraction in a worker thread puts it on a separate JavaScript thread with its own event loop, so the main thread stays free to handle other callbacks.
- **The memory limit.** \`resourceLimits.maxOldGenerationSizeMb\` caps the worker's JavaScript heap, so a pathological document can terminate the worker instead of exhausting the whole process. Remember that the limit only applies to the JavaScript engine, not to external data such as \`ArrayBuffer\`s.
- **The time limit.** \`AbortSignal.timeout(...)\` aborts after a deadline, and the adapter then calls \`worker.terminate()\`. Terminating in \`finally\` makes sure the worker is cleaned up on success and failure.
- **One worker per PDF vs a pool.** Each call creates a new V8 isolate. As measured in chapter 9, creating a worker and waiting for its \`'online'\` event took about 24 to 38 ms on this machine. The gain is full isolation: the memory used by a bad PDF is released when its worker ends, and \`worker.terminate()\` never leaves dirty state behind in a pool. The alternative is a worker pool such as Piscina, which reuses workers and spreads the startup cost across many jobs, but the worker must then be recycled after a timeout or an out-of-memory error.
- **The queue.** Because the extraction runs as part of a BullMQ job, it is outside the HTTP request path, and the queue provides retries and persistence. If you are asked whether the BullMQ processor runs in the same process as the HTTP server, answer from what you actually know about that deployment; the general point is that a CPU-heavy processor in the same process would still block that process's loop, while the worker thread moves the CPU work off it.

Do not add numbers you did not measure, such as latency improvements, and do not claim experience with infrastructure you did not work on.

---

## 12. How to answer Q3 in an interview

Aim for about **90 seconds**, in four steps: the model, the phases, the effect of CPU work, and the solutions with your experience.

1. **The model.** Node runs JavaScript on a single main thread, driven by the event loop implemented in libuv. It handles many concurrent connections by offloading I/O: network I/O to the operating system, and file system, \`dns.lookup\`, some crypto and zlib to the libuv thread pool, which has 4 threads by default. Each callback runs to completion.
2. **The phases.** Name them in order: timers, pending callbacks, idle and prepare (internal), poll, check, close callbacks. Say what matters in each: timers run \`setTimeout\` and \`setInterval\` callbacks; poll runs I/O callbacks and is where the loop sleeps when idle; check runs \`setImmediate\`; close callbacks handle abrupt closes. Mention that since Node 20 (libuv 1.45) timers run after poll in each iteration. Then add that \`process.nextTick\` and promise microtasks are not phases: they run between callbacks, and since Node 11 after each timer and immediate.
3. **CPU-intensive work.** Because callbacks run to completion and nothing preempts them, a long synchronous task, such as a heavy hash, parsing a huge JSON or a catastrophic regular expression, blocks the loop. Every other request waits, including health checks, so latency and throughput suffer, and malicious input can cause a denial of service. \`await\` does not help if the work itself is synchronous.
4. **Solutions and experience.** Bound input sizes. Move CPU work to worker threads, or use asynchronous APIs that run on the thread pool. Use cluster or replicas to use more cores and isolate crashes. Move long jobs out of the request path with BullMQ, remembering that a CPU-heavy processor in the same process still blocks the loop unless it runs in a separate process or uses a worker thread. Then mention the PDF extraction at EDGE.

### Example spoken answer

> "Node.js runs your JavaScript on a single main thread, and the event loop, which comes from libuv, decides which callback runs next. It can handle many concurrent connections because I/O is offloaded: network I/O is handled by the operating system, and things like file system operations, dns.lookup, pbkdf2 and zlib go to the libuv thread pool, which has four threads by default. Each JavaScript callback runs to completion.
>
> The loop goes through phases. In the timers phase it runs callbacks from setTimeout and setInterval whose time has passed. Then pending callbacks runs some deferred system callbacks, like certain TCP errors. Idle and prepare are internal. In the poll phase it picks up I/O events and runs their callbacks, and this is where the loop sleeps when there is nothing to do, at most until the next timer. The check phase runs setImmediate callbacks, and close callbacks handles things like a socket destroyed abruptly. Since Node 20, timers run at the end of each iteration, after poll. process.nextTick and promise callbacks are not a phase: they run between callbacks, before the loop continues, and since Node 11 they run after each timer and each immediate.
>
> The consequence for a NestJS app is that if a controller, pipe or service does heavy synchronous work, like a heavy hash, parsing a huge JSON or a bad regular expression, nothing else runs until it finishes. Other requests wait, health checks can time out, and throughput drops. And await doesn't help if the work itself is synchronous, because it still runs on the main thread.
>
> To avoid that, I limit input sizes, and I move CPU work off the main thread with worker threads, or use async APIs that run on the thread pool. Cluster or more replicas help use more cores. For long jobs, I move the work to a BullMQ queue, but the processor has to run in a separate process or use a worker thread, otherwise it blocks the same loop. At EDGE I implemented PDF text extraction in a worker thread, off the event loop, with time and memory limits, as part of a BullMQ job, so a CPU-heavy PDF wouldn't block the rest of the process."

### Common interviewer traps

- Saying "Node is single-threaded" without mentioning the thread pool, V8 threads and worker threads.
- Saying "network I/O uses the thread pool". It does not; the thread pool is for file system, \`dns.lookup\`, some crypto and zlib.
- Saying "\`await\` makes code run in the background". \`await\` only yields while waiting for an asynchronous result.
- Saying "BullMQ moves CPU work off the event loop" without saying the worker must run separately or use a worker thread.
- Saying "\`process.nextTick\` runs on the next loop iteration". It runs before the loop continues; \`setImmediate\` runs in the check phase.
- Giving a fixed order for \`setTimeout(fn, 0)\` and \`setImmediate\` in the main module. It is non-deterministic there.
- Forgetting that since Node 15 an unhandled rejection crashes the process by default.

---`,
  sources: [
    {
      "title": "The Node.js Event Loop",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick",
      "type": "doc"
    },
    {
      "title": "Don't Block the Event Loop (or the Worker Pool)",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop",
      "type": "doc"
    },
    {
      "title": "Timers",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/timers.html",
      "type": "doc"
    },
    {
      "title": "Process: process.nextTick, queueMicrotask, unhandledRejection",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/process.html",
      "type": "doc"
    },
    {
      "title": "Command-line API: --unhandled-rejections and UV_THREADPOOL_SIZE",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/cli.html",
      "type": "doc"
    },
    {
      "title": "Performance measurement APIs: monitorEventLoopDelay and eventLoopUtilization",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/perf_hooks.html",
      "type": "doc"
    },
    {
      "title": "Worker threads",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/worker_threads.html",
      "type": "doc"
    },
    {
      "title": "Cluster",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/cluster.html",
      "type": "doc"
    },
    {
      "title": "Asynchronous context tracking: AsyncLocalStorage",
      "author": "OpenJS Foundation (Node.js docs)",
      "url": "https://nodejs.org/api/async_context.html",
      "type": "doc"
    },
    {
      "title": "Node.js 11.0.0 Release Notes (nextTick queue after each immediate and timer)",
      "author": "OpenJS Foundation (Node.js)",
      "url": "https://nodejs.org/en/blog/release/v11.0.0",
      "type": "doc"
    },
    {
      "title": "Node.js 15.0.0 Release Notes (throw on unhandled rejections)",
      "author": "OpenJS Foundation (Node.js)",
      "url": "https://nodejs.org/en/blog/release/v15.0.0",
      "type": "doc"
    },
    {
      "title": "libuv Design overview",
      "author": "libuv contributors",
      "url": "https://docs.libuv.org/en/v1.x/design.html",
      "type": "doc"
    },
    {
      "title": "libuv Thread pool work scheduling",
      "author": "libuv contributors",
      "url": "https://docs.libuv.org/en/v1.x/threadpool.html",
      "type": "doc"
    },
    {
      "title": "libuv Event loop (uv_loop_t)",
      "author": "libuv contributors",
      "url": "https://docs.libuv.org/en/v1.x/loop.html",
      "type": "doc"
    },
    {
      "title": "Faster async functions and promises",
      "author": "Maya Armyanova and Benedikt Meurer (V8 blog)",
      "url": "https://v8.dev/blog/fast-async",
      "type": "article"
    },
    {
      "title": "Sandboxed processors",
      "author": "BullMQ documentation",
      "url": "https://docs.bullmq.io/guide/workers/sandboxed-processors",
      "type": "doc"
    },
    {
      "title": "Clinic.js Doctor",
      "author": "Clinic.js",
      "url": "https://clinicjs.org/documentation/doctor/",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "What the heck is the event loop anyway? | Philip Roberts | JSConf EU",
      "channel": "JSConf",
      "url": "https://www.youtube.com/watch?v=8aGhZQkoFbQ",
      "duration": "26:52"
    },
    {
      "title": "Morning Keynote- Everything You Need to Know About Node.js Event Loop - Bert Belder, IBM",
      "channel": "node.js",
      "url": "https://www.youtube.com/watch?v=PNa9OMajw9w",
      "duration": "15:41"
    },
    {
      "title": "The Node.js Event Loop: Not So Single Threaded",
      "channel": "node.js",
      "url": "https://www.youtube.com/watch?v=zphcsoSJMvM",
      "duration": "31:54"
    },
    {
      "title": "Broken Promises - James Snell, NearForm",
      "channel": "node.js",
      "url": "https://www.youtube.com/watch?v=XV-u_Ow47s0",
      "duration": "33:49"
    }
  ],
  interviewQuestion: {
    question: "Can you explain the Node.js Event Loop phases, and how CPU-intensive tasks can affect a NestJS application's responsiveness?",
    tips: `- Mostra que você entende o core do Node: ele roda num single-thread pra execução do código JavaScript, orquestrado pela libuv com thread pool pra operações de I/O de disco/crypto.
- Explica que se alguém colocar um processamento pesado síncrono (ex: hash pesado, parse de JSON gigante ou loop matemático) na thread principal, o event loop trava e nenhuma outra requisição HTTP é respondida enquanto isso não terminar.
- A solução sênior: tirar essa carga da thread principal usando Worker Threads, ou melhor ainda na sua stack, jogando essa tarefa pesada pra uma fila assíncrona (BullMQ com Redis) ou pra um microserviço em Go, que lida com concorrência paralela em multi-core de forma nativa e muito mais barata.

Note: the first and third tips are good, with two clarifications. (1) The libuv thread pool is not only for disk I/O and crypto: it also runs \`dns.lookup\` and \`dns.lookupService\` and the asynchronous zlib APIs, while network I/O does not use it. (2) A BullMQ queue takes the heavy task out of the HTTP request path, but it does not by itself move CPU work off the event loop: if the BullMQ processor runs in the same process as the HTTP server, a CPU-heavy job still blocks that loop. Run the worker in a separate process, use a sandboxed processor, or do the CPU work in a worker thread (see chapter 9).`,
  },
  followUps: [
    {
      "question": "What are the phases of the Node.js event loop, and what runs in each?",
      "answerOutline": "- **Timers:** callbacks from `setTimeout` and `setInterval` whose threshold has passed. The delay is a minimum, not a guarantee.\n- **Pending callbacks:** some deferred system callbacks, such as certain TCP errors like `ECONNREFUSED`.\n- **Idle, prepare:** internal use only.\n- **Poll:** retrieves new I/O events and runs I/O callbacks. When idle, the loop can sleep here, at most until the next timer is due.\n- **Check:** `setImmediate` callbacks.\n- **Close callbacks:** close events, for example after `socket.destroy()`.\n- Since libuv 1.45 (Node 20), timers run at the end of each iteration, after close callbacks; before that they ran before polling. libuv still runs timers once before the loop starts.\n- `process.nextTick` and promise microtasks are not phases; they run between callbacks.\n- In practice, inside an I/O callback, `setImmediate` still runs before a `setTimeout(fn, 0)`, because the loop goes from poll to check before reaching timers."
    },
    {
      "question": "Is Node.js single-threaded?",
      "answerOutline": "- JavaScript on the main thread is single-threaded, and each callback runs to completion.\n- The process has more threads: the libuv thread pool (4 by default), V8 threads for garbage collection and compilation, and any worker threads.\n- So Node is concurrent on one JavaScript thread, and parallel only for work done by other threads or processes."
    },
    {
      "question": "What is the difference between process.nextTick, queueMicrotask, setImmediate and setTimeout(fn, 0)?",
      "answerOutline": "- `process.nextTick`: next tick queue, drained after the current operation and before promise microtasks in CommonJS. It is marked legacy since Node 22.7.0, which recommends `queueMicrotask`. Legacy does not mean deprecated: it remains supported and is not slated for removal.\n- `queueMicrotask` and promise callbacks: microtask queue, drained right after the next tick queue.\n- In ES modules, top-level promise and `queueMicrotask` callbacks run before `process.nextTick`, because the module is evaluated inside the microtask queue.\n- `setImmediate`: check phase, after poll.\n- `setTimeout(fn, 0)`: timers phase, with the delay clamped to 1 ms.\n- Inside an I/O callback, `setImmediate` always runs before `setTimeout(fn, 0)`. In the main module the order is non-deterministic."
    },
    {
      "question": "What changed in Node 11 regarding timers and microtasks?",
      "answerOutline": "- Before Node 11, Node ran all due timer callbacks (or all immediates) and only then drained next ticks and promise microtasks.\n- Since Node 11, the next tick queue and microtasks run after each timer and each immediate callback, closer to browser behavior.\n- So two timers that expire together print `t1, p1, t2, p2` on Node 11 and later, instead of `t1, t2, p1, p2`."
    },
    {
      "question": "Can process.nextTick or promises starve I/O?",
      "answerOutline": "- Yes. Both queues are drained completely, including callbacks added during the drain, so a recursive `process.nextTick` or promise chain keeps the loop from reaching poll, timers and check.\n- Measured on this machine: a recursive next tick or promise chain lasting 500 ms delayed a 10 ms timer until about 500 ms.\n- A recursive `setImmediate` does not starve the loop, because immediates scheduled during the check phase run in the next iteration. In the same test the 10 ms timer fired at 10 ms."
    },
    {
      "question": "Which operations use the libuv thread pool, and what happens when it is saturated?",
      "answerOutline": "- File system APIs (except watchers and synchronous versions), `dns.lookup` and `dns.lookupService`, asynchronous crypto such as `pbkdf2`, `scrypt`, `randomBytes` and `generateKeyPair`, and asynchronous zlib.\n- Network I/O does not use it.\n- Default size 4, configurable with `UV_THREADPOOL_SIZE` before startup, up to 1024.\n- When all threads are busy, new tasks wait. Measured on this machine: with a pool of 1, four ~520 ms `pbkdf2` calls finished after 519, 1034, 1547 and 2060 ms, and a file read and a `dns.lookup` waited until about 2065 ms. With the default pool of 4, all finished in about 540 to 610 ms."
    },
    {
      "question": "What happens if a NestJS controller runs a 2-second synchronous computation?",
      "answerOutline": "- The callback runs to completion and nothing preempts it, so no other request, timer or I/O callback runs on that thread meanwhile.\n- Measured on this machine: a `/health` request sent by a separate client during a 2-second blocking handler waited about 1903 ms, and the maximum event loop delay was about 2003 ms.\n- Latency percentiles jump, throughput drops, and health checks or probes can time out."
    },
    {
      "question": "Does await move CPU-heavy work off the event loop?",
      "answerOutline": "- No. An async function runs synchronously until it awaits something that is not ready, and `await` only yields while waiting for that result.\n- `await Promise.resolve(heavySyncWork())` still runs `heavySyncWork()` on the main thread first. Measured on this machine, it blocked `/health` for about 1903 ms, the same as the plain synchronous version.\n- To move CPU work off the thread, use a worker thread, a thread pool API, or another process."
    },
    {
      "question": "How do you detect that the event loop is blocked?",
      "answerOutline": "- `perf_hooks.monitorEventLoopDelay()` records how late a sampling timer fires, in nanoseconds. Look at p99 and max over recent windows.\n- `perf_hooks.eventLoopUtilization()` gives the share of time the loop spent outside the event provider. It can be high even when the CPU is idle, for example during `spawnSync`.\n- Also watch latency percentiles of cheap endpoints, CPU profiles, and tools such as Clinic.js Doctor."
    },
    {
      "question": "How do worker threads help, and what are their costs?",
      "answerOutline": "- Each worker has its own V8 isolate, event loop and memory, so CPU-heavy JavaScript runs in parallel without blocking the main thread.\n- Measured on this machine: with the 2-second work in a worker, `/health` responded in 1 to 2 ms and the maximum loop delay was about 16 ms.\n- Costs: creating a worker took about 24 to 38 ms on this machine, so use a pool; messages are copied with structured clone unless transferred.\n- `resourceLimits.maxOldGenerationSizeMb` caps the worker heap, and `worker.terminate()` stops it, for example on a timeout."
    },
    {
      "question": "Does sending a CPU-heavy task to BullMQ keep the API responsive?",
      "answerOutline": "- It takes the task out of the HTTP request path, so the client can get a quick response with a job id.\n- But the processor is JavaScript. If the BullMQ worker runs in the same process as the HTTP server, a CPU-heavy job still blocks that loop.\n- BullMQ also notes that CPU-heavy processors can delay lock renewal and cause stalled jobs. Sandboxed processors run in a separate process or, since BullMQ 3.13.0, in a worker thread.\n- So run workers separately, use sandboxed processors, or do the CPU work in a worker thread."
    },
    {
      "question": "What is partitioning, and when is it enough?",
      "answerOutline": "- Partitioning splits long work into small slices and schedules the next slice with `setImmediate` or `setTimeout`, so other callbacks run between slices.\n- Measured on this machine: 2 seconds of work in 5 ms slices kept `/health` between 3 and 10 ms, with a maximum loop delay of 14 ms.\n- Use `setImmediate`, not `process.nextTick` or promises, because microtasks are drained before the loop continues.\n- It does not use more cores, so it fits simple loops, not heavy computation."
    },
    {
      "question": "What happens with an unhandled promise rejection in Node?",
      "answerOutline": "- Since Node 15, the default `--unhandled-rejections=throw` raises it as an uncaught exception if no `unhandledRejection` listener is set, and the process exits.\n- Measured on this machine with Node 24.24.0: the default exited with code 1; `--unhandled-rejections=warn` printed a warning and continued.\n- A handler attached in a microtask, a next tick or after an `await` still counts as handled; one attached later in a timer is too late.\n- `try/catch` around an async call that is not awaited does not catch its rejection, and a floating promise in a handler can crash the process after the handler returned."
    },
    {
      "question": "How do you keep a request id available across awaits without passing it everywhere?",
      "answerOutline": "- Use `AsyncLocalStorage`: `als.run({ requestId }, callback)` and `als.getStore()` anywhere in the asynchronous chain of that request.\n- Measured on this machine: five concurrent requests each saw their own id after several awaits, while a module-level variable made every request see the last id.\n- Prefer `run` over `enterWith`, which is experimental and can leak context into later handlers."
    },
    {
      "question": "How does cluster relate to event loop blocking?",
      "answerOutline": "- Cluster runs several Node processes sharing a port, distributed round-robin by default on platforms other than Windows.\n- Each worker has its own loop, so one blocked worker does not block the others, and a crash does not kill the others.\n- It costs more memory and shares no in-memory state, and requests assigned to a blocked worker still wait. For CPU-heavy tasks, worker threads or queues are more direct."
    },
    {
      "question": "Why a new worker per job instead of a pool?",
      "answerOutline": "- With few jobs and large documents, isolation is worth more than the startup milliseconds.\n- Each new worker creates a V8 isolate, which took about 24 to 38 ms on this machine. Its memory is released when the worker ends, and terminating it cannot leave dirty state for the next job.\n- A pool such as Piscina amortizes startup and is a better fit for frequent jobs, but workers must be recycled after a timeout or an out-of-memory error."
    }
  ],
  exercise: `## Exercise: Block the event loop, measure it, and fix it

Work in a scratch folder with Node 20 or later. Use two terminals or two processes: one for the server, one for the client. Record your numbers; they depend on the machine.

### Part 1: Ordering
1. Write a CommonJS file and an ES module that schedule \`setTimeout(fn, 0)\`, \`setImmediate\`, \`process.nextTick\`, \`Promise.resolve().then\` and \`queueMicrotask\`, and print \`sync\` at the end of the script.
2. Run each several times and write down the orders. Explain the CommonJS vs ES module difference with the next tick queue and the microtask queue.
3. Move the \`setTimeout\` and \`setImmediate\` calls inside an \`fs.readFile\` callback and confirm that \`setImmediate\` always runs first.

### Part 2: Blocking and latency
1. Create an HTTP server with \`/block\`, which runs a busy loop for 2 seconds, and \`/health\`, which returns \`ok\`.
2. From a separate client process, call \`/block\`, and 100 ms later call \`/health\` three times. Record the \`/health\` latencies.
3. Add \`monitorEventLoopDelay({ resolution: 10 })\` to the server and print \`max / 1e6\` at the end.
4. Change \`/block\` to \`await Promise.resolve(busyLoop())\` and repeat. Explain why nothing changes.

### Part 3: Fixes
1. Move the busy loop into a worker thread and repeat the measurement.
2. Split the busy loop into 5 ms slices scheduled with \`setImmediate\` and repeat.
3. Replace the busy loop with asynchronous \`crypto.pbkdf2\` and repeat.
4. Compare \`/health\` latency and maximum event loop delay across all versions.

### Part 4: Thread pool and errors
1. Start four asynchronous \`pbkdf2\` calls together with one \`fs.readFile\` and one \`dns.lookup\`. Run with the default pool and with \`UV_THREADPOOL_SIZE=1\`, and compare completion times.
2. Call an async function that throws without awaiting it inside \`try/catch\`. Observe the result, then fix it with \`await\`.
3. Reject a promise and attach \`.catch\` in a \`queueMicrotask\` and in a \`setTimeout\`. Explain the difference.

### What "done" looks like
- You can list the phases in order and say what runs in each, including where timers run since Node 20.
- You measured \`/health\` being delayed by \`/block\`, showed that \`await\` did not fix it, and fixed it with a worker thread, partitioning or the thread pool.
- You can explain why a saturated thread pool delays file reads and \`dns.lookup\`.
- You can explain the default behavior of unhandled rejections since Node 15.
- You can explain why a CPU-heavy BullMQ processor must run separately or in a worker thread.`,
  checklist: [
    {
      "id": "c1",
      "label": "Describe the single-threaded JavaScript model, run-to-completion, and libuv's role, including the thread pool and what does not use it"
    },
    {
      "id": "c2",
      "label": "List the event loop phases in order, say what runs in each, and mention that timers run after poll since Node 20"
    },
    {
      "id": "c3",
      "label": "Explain the ordering of nextTick, promise microtasks, setImmediate and timers, including CommonJS vs ES modules and the Node 11 change"
    },
    {
      "id": "c4",
      "label": "Explain how synchronous CPU work blocks HTTP responsiveness in NestJS, and measure it with a separate client and monitorEventLoopDelay"
    },
    {
      "id": "c5",
      "label": "Compare partitioning, worker threads, thread pool APIs, cluster and BullMQ, and explain why a BullMQ processor in the same process can still block the loop"
    },
    {
      "id": "c6",
      "label": "Explain unhandled rejections since Node 15 and how AsyncLocalStorage keeps per-request context across awaits"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q3 and relate it to the PDF extraction in a worker thread at EDGE without inventing details"
    }
  ],
  sourceQuestion: 3,
};
