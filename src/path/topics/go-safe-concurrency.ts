import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-safe-concurrency",
  moduleId: "go-interviews",
  title: "Safe concurrency in Go",
  summary: "Prevent goroutine leaks and races with context, WaitGroup, mutexes, and -race.",
  status: "researched",
  reading: `## 1. Goroutines, the scheduler in brief, and why "cheap" is not "free"

A goroutine is a function executing concurrently with other goroutines in the same address space. Unlike OS threads, which typically reserve a fixed stack of 1 MB to 8 MB and require a kernel context switch to schedule, a goroutine starts with a small stack (about 2 KB) that grows and shrinks dynamically on the heap as needed. The Go runtime multiplexes thousands of goroutines onto a small pool of OS threads using an **M:N work-stealing scheduler** commonly called the **GMP model**:

- **G (Goroutine):** the unit of execution (its stack, instruction pointer, and scheduling state).
- **M (Machine):** an OS thread managed by the operating system.
- **P (Processor):** a logical scheduling context holding a local run queue of runnable Gs. The number of Ps is controlled by \`GOMAXPROCS\`.

When a goroutine blocks on a channel operation, a mutex, or network I/O (via Go's integrated netpoller), the runtime parks the G in user space and immediately runs another runnable G on the same M, without paying for a kernel thread switch. Since **Go 1.14**, goroutines are also **asynchronously preemptible**: a tight loop with no function calls no longer potentially deadlocks the scheduler or significantly delays garbage collection. (The next topic covers the scheduler in depth.) Starting in **Go 1.25**, \`GOMAXPROCS\` on Linux is also container-aware: it defaults to the minimum of logical CPUs and the cgroup CPU bandwidth limit, and updates dynamically if the limit changes.

It is equally important to separate **concurrency** from **parallelism**, a distinction Rob Pike made famous in his 2012 Waza talk: *concurrency is about dealing with lots of things at once* (program structure), while *parallelism is about doing lots of things at once* (simultaneous execution across CPU cores). You write concurrent code to structure independent workflows cleanly; Go's scheduler executes them in parallel when multiple Ps and CPU cores are available.

**Why "cheap" is not "free":** In interviews, saying "goroutines are cheap so I just spawn one per task" is a red flag. Every live goroutine still has real costs:

1. **Memory retention:** Each goroutine holds at least its stack (minimum ~2 KB, often much larger if it has called deep functions) plus every heap object reachable from its stack variables. A blocked goroutine is a GC root—the garbage collector will never reclaim it or the objects it points to.
2. **Scheduler and GC scanning overhead:** More live goroutines mean more stacks for the garbage collector to scan during mark phases and more scheduling work.
3. **Downstream exhaustion:** Spawning an unbounded goroutine per incoming item can exhaust database connection pools, file descriptors, or downstream API rate limits in milliseconds.

Treat goroutines as managed resources with explicit lifetimes and bounded concurrency, not fire-and-forget threads.

## 2. Data races vs. race conditions, and the Go Memory Model

Interviewers frequently test whether you know the difference between a **data race** and a **race condition**:

- A **data race** occurs when two or more goroutines access the same memory location concurrently, at least one of the accesses is a write, and there is no synchronization ordering them. In Go, a data race on multi-word values (like slices, strings, interfaces, or maps) can produce torn reads, corrupted internal structures, or a fatal runtime crash (\`fatal error: concurrent map writes\`).
- A **race condition** is a broader logic bug where the correctness of a program depends on the non-deterministic timing or interleaving of concurrent operations. **You can have a race condition even with zero data races.**

Consider a bank withdrawal protected by a mutex:

\`\`\`go
// No data race (each method locks the mutex),
// BUT still a race condition (check-then-act across two separate locks).
func WithdrawUnsafe(acc *Account, amount int) error {
	if acc.Balance() < amount { // acquires and releases lock
		return errors.New("insufficient funds")
	}
	// Another goroutine can withdraw here!
	acc.Debit(amount) // acquires and releases lock again
	return nil
}
\`\`\`

Every individual read and write is locked, so \`go test -race\` will report **nothing**. Yet two concurrent withdrawals can both see sufficient balance and overdraw the account. The fix is to make the entire check-then-act invariant atomic under a single lock acquisition.

### The Go Memory Model in practical terms

The **Go Memory Model** (\`go.dev/ref/mem\`) specifies when a write to a variable in one goroutine is guaranteed to be observed by a read in another. Modern CPUs and compilers reorder memory operations and keep values in registers or per-core caches. Without explicit synchronization, a goroutine reading a shared flag written by another goroutine might never see the update—or might see updates in a different order than they were written.

In practice, you rely on **happens-before** relationships established by Go's synchronization primitives:

1. **Goroutine creation:** The \`go\` statement that starts a new goroutine happens before the goroutine's execution begins. (However, goroutine exit has *no* automatic happens-before guarantee unless you synchronize on it with a channel or \`WaitGroup\`.)
2. **Channel send and receive:** A send on a channel is synchronized before the completion of the corresponding receive from that channel.
3. **Channel close:** Closing a channel is synchronized before a receive that returns a zero value because the channel is closed.
4. **Unbuffered channel receive:** A receive from an unbuffered channel is synchronized before the completion of the corresponding send (the rendezvous guarantee).
5. **Buffered channels:** The *k*th receive from a channel with capacity *C* is synchronized before the completion of the (*k* + *C*)th send on that channel. This is the rule that makes a buffered-channel semaphore correct. With \`sem := make(chan struct{}, N)\`, a goroutine acquires a slot by sending and releases it by receiving. Because a send can complete only after the receive that freed its slot, at most *N* goroutines hold a slot at once, and the work done by the goroutine that released a slot happens before the work of the goroutine that later acquires it.
6. **Mutexes:** For a \`sync.Mutex\` or \`sync.RWMutex\`, call *n* of \`Unlock()\` happens before call *m* of \`Lock()\` returns (for *n < m*).
7. **\`sync.Once\`:** A single call to \`f()\` from \`once.Do(f)\` happens before any call to \`once.Do(f)\` returns.
8. **\`sync/atomic\`:** If the effect of an atomic operation *A* is observed by an atomic operation *B*, then *A* is synchronized before *B*. All atomic operations executed in a program behave as though they executed in some sequentially consistent order. This also publishes earlier non-atomic writes: if one goroutine writes \`data\` and then calls \`flag.Store(true)\`, and another goroutine later observes \`flag.Load() == true\`, that load is synchronized after the store, so the second goroutine is guaranteed to see the write to \`data\`.

The takeaway from the Memory Model is blunt: **if you want to be clever without synchronization, don't.** Always establish a clear happens-before edge with channels, mutexes, \`WaitGroup\`, or atomics.

## 3. Channels: semantics, ownership, nil channels, and select

Channels are typed, concurrency-safe conduits for passing values and synchronizing goroutines. Understanding their exact runtime behavior prevents both panics and silent deadlocks.

### Unbuffered vs. buffered channels

- **Unbuffered channel (\`make(chan T)\`):** Has capacity 0. A send blocks until another goroutine is ready to receive, and a receive blocks until another goroutine is ready to send. Unbuffered channels give you a **strong synchronization guarantee**: when the send finishes, you know the receiver has taken the value.
- **Buffered channel (\`make(chan T, n)\`):** Has an internal ring buffer of capacity \`n\`. Sends only block when the buffer is full; receives only block when the buffer is empty. A buffer decouples sender and receiver timing, which is useful for **bounded queues**, **semaphores**, or **avoiding a blocked single-result send after a timeout**.

A common mistake is adding a large arbitrary buffer (like \`make(chan Job, 10000)\`) to "fix" a deadlock or "make it faster." Buffering hides backpressure, increases memory use, and turns a deterministic deadlock into a bug that only triggers under load. Choose a buffer size with a specific reason (for example, \`1\` for a single-shot result channel, or \`N\` matching your semaphore concurrency limit).

### Channel axioms and ownership

Every Go backend engineer should have the channel state table memorized:

| Operation | \`nil\` channel | Open channel | Closed channel |
|---|---|---|---|
| **Send (\`ch <- v\`)** | Blocks forever | Sends (blocks if full/unbuffered) | **Panics** |
| **Receive (\`v, ok := <-ch\`)** | Blocks forever | Receives (blocks if empty) | Returns zero value immediately (\`ok == false\`) |
| **Close (\`close(ch)\`)** | **Panics** | Closes channel (broadcasts to all receivers) | **Panics** |

From this table comes the golden rule of **channel ownership**:

> **The goroutine that writes to a channel should be the one that closes it. Receivers should never close a channel.**

If a receiver closes a channel, a concurrent sender can panic with \`send on closed channel\`. If there are multiple senders, none of them can safely close the channel alone—coordinate them with a \`sync.WaitGroup\` and close the channel in a dedicated goroutine after \`wg.Wait()\` returns. Also remember that **you do not have to close every channel**: channels are not file descriptors; an unreferenced channel is garbage-collected automatically. Close a channel only when receivers need a signal that no more values will arrive (for example, to terminate a \`for v := range ch\` loop or broadcast cancellation).

Also watch out for **unsynchronized send and close**: even if you think only one send happens, calling \`go func() { ch <- x }()\` and \`close(ch)\` concurrently without waiting for the send is a data race and can panic.

### \`select\` and the nil-channel trick

\`select\` lets a goroutine wait on multiple channel operations simultaneously:

- If **multiple cases** are ready at the same time, Go chooses one **uniformly at random** to avoid starvation.
- If **no case** is ready, \`select\` blocks until one becomes ready—unless there is a \`default\` case, which runs immediately (non-blocking check). Never put an empty \`default\` inside a tight \`for\` loop, or you will spin-burn 100% CPU.
- **Disabling a case with \`nil\`:** Because sending or receiving on a \`nil\` channel blocks forever, setting a channel variable to \`nil\` inside a \`select\` loop cleanly disables that branch. This is the idiomatic way to merge two input channels and stop reading from whichever one closes first:

\`\`\`go
func mergeTwo(ctx context.Context, a, b <-chan string) <-chan string {
	out := make(chan string)
	go func() {
		defer close(out)
		for a != nil || b != nil {
			select {
			case <-ctx.Done():
				return
			case v, ok := <-a:
				if !ok {
					a = nil // disable this case; never spin on closed channel
					continue
				}
				select {
				case out <- v:
				case <-ctx.Done():
					return
				}
			case v, ok := <-b:
				if !ok {
					b = nil
					continue
				}
				select {
				case out <- v:
				case <-ctx.Done():
					return
				}
			}
		}
	}()
	return out
}
\`\`\`

Notice why we also wrapped \`out <- v\` in a \`select\` with \`<-ctx.Done()\`: if the caller cancels \`ctx\` and stops reading \`out\`, the merger goroutine exits cleanly instead of leaking on the send.

## 4. Mutex, RWMutex, and atomics: choosing between channels and locks

Go's famous proverb from *Effective Go* and the Go Blog is:

> *"Do not communicate by sharing memory; instead, share memory by communicating."*

This proverb teaches a design mindset: passing ownership of data over a channel avoids shared mutable state. However, **it is not a ban on mutexes**. Both *Effective Go* and Go's own standard library use \`sync.Mutex\` extensively. Forcing a channel and a dedicated "actor" goroutine around a simple in-memory map or counter adds indirection, allocations, and goroutine lifecycle complexity for zero benefit.

### A practical decision heuristic

- **Use channels when you are:**
  - Passing ownership of data from one stage to another (pipelines).
  - Distributing units of work to a pool of workers.
  - Communicating asynchronous results or signaling lifecycle events (\`ctx.Done()\`, shutdown signals).
- **Use \`sync.Mutex\` / \`sync.RWMutex\` when you are:**
  - Protecting internal state of a struct (caches, connection registries, rate-limiter state, token stores).
  - Maintaining invariants across multiple fields in a critical section.
  - Keeping code synchronous and simple without needing to spawn and stop a background goroutine.

### \`sync.Mutex\` vs. \`sync.RWMutex\` vs. \`sync/atomic\`

- **\`sync.Mutex\`:** Mutual exclusion for one goroutine at a time. Always keep critical sections short—never hold a mutex while making a network call or database query, or every other goroutine waiting on the lock will stall. Use \`defer mu.Unlock()\` so panics or early returns cannot leave the lock held.
- **\`sync.RWMutex\`:** Allows multiple concurrent readers (\`RLock\`) or a single exclusive writer (\`Lock\`). It is only faster than \`sync.Mutex\` when reads vastly outnumber writes **and** the critical section is non-trivial; for tiny critical sections under contention, \`RWMutex\` can actually be slower because every \`RLock\`/ \`RUnlock\` performs atomic updates on shared cache lines. Also remember Go mutexes are **not reentrant**: calling \`Lock()\` twice in the same goroutine (or calling \`Lock()\` while holding \`RLock()\`) deadlocks immediately. \`RWMutex\` also prohibits recursive read-locking: if a writer is waiting for the lock, a goroutine that already holds \`RLock\` and calls \`RLock\` again can block behind that writer, and the \`sync\` docs say \`RLock\` should not be used for recursive read locking.
- **Never copy a mutex after first use:** Always pass structs containing a \`sync.Mutex\` or \`sync.WaitGroup\` by pointer (\`*Cache\`). Copying a locked mutex copies its locked state and causes subtle deadlocks (\`go vet\` checks for this with the \`copylocks\` analyzer).
- **\`sync/atomic\`:** Best for single-word lock-free primitives like counters, feature flags, or swapping an immutable config snapshot via \`atomic.Pointer[Config]\` (added in Go 1.19, alongside typed \`atomic.Int64\` and \`atomic.Bool\`). Do not use atomics to coordinate invariants across multiple variables—use a mutex.
- **\`sync.OnceFunc\`, \`sync.OnceValue\`, and \`sync.OnceValues\` (Go 1.21):** small wrappers around \`sync.Once\` for lazily initializing a function or a value on first use; the returned function may be called concurrently.
- **\`sync.Map\`:** specialized, and most code should use a plain map with separate locking. It is optimized for two cases: the entry for a given key is only ever written once but read many times (as in caches that only grow), or multiple goroutines read, write, and overwrite entries for disjoint sets of keys. Outside those cases, a map plus a mutex is the better default.

\`\`\`go
type SessionCache struct {
	mu       sync.RWMutex
	sessions map[string]Session
}

func (c *SessionCache) Get(id string) (Session, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	s, ok := c.sessions[id]
	return s, ok
}

func (c *SessionCache) Set(id string, s Session) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.sessions[id] = s
}
\`\`\`

## 5. Goroutine lifecycles and the 5 classic leak patterns

Dave Cheney summarized goroutine safety in one sentence that belongs in every Go interview answer:

> **"Never start a goroutine without knowing how it will stop."**

A **goroutine leak** happens when a goroutine blocks forever on a channel, lock, or I/O call that can never complete. Because the Go runtime does not garbage-collect blocked goroutines, leaked goroutines accumulate until the service runs out of memory (OOM) or degrades under GC pressure.

Here are the five leak patterns that show up most often in real backend services and interviews, along with their fixes.

### Leak 1: Blocked send on an abandoned result channel after timeout

\`\`\`go
// LEAK: if ctx times out, nobody reads ch, so the goroutine blocks forever on ch <- res.
func fetchSlowBroken(ctx context.Context) (string, error) {
	ch := make(chan string) // unbuffered!
	go func() {
		res := doExpensiveWork()
		ch <- res // blocks forever if caller already returned
	}()

	select {
	case res := <-ch:
		return res, nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}
\`\`\`

**Fix:** Make \`ch\` buffered with capacity 1 (\`make(chan string, 1)\`) so the goroutine can deposit its result and exit even if the caller already timed out, **and** pass \`ctx\` into \`doExpensiveWork(ctx)\` so the work itself stops early when canceled.

\`\`\`go
// FIXED: buffered result channel + context propagation into the work itself.
func fetchSlowFixed(ctx context.Context) (string, error) {
	ch := make(chan string, 1)
	go func() {
		res, err := doExpensiveWork(ctx)
		if err != nil {
			return
		}
		ch <- res // never blocks, even if caller timed out
	}()

	select {
	case res := <-ch:
		return res, nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}
\`\`\`

### Leak 2: Blocked receive on a channel that is never closed

\`\`\`go
// LEAK: if producer returns early on error without closing jobs, worker sits forever.
go func() {
	for job := range jobs {
		process(job)
	}
}()
\`\`\`

**Fix:** Ensure the producer always calls \`defer close(jobs)\` on every exit path, or have the worker \`select\` on both \`<-jobs\` and \`<-ctx.Done()\`.

### Leak 3: Forgetting \`defer cancel()\` on derived contexts

When you call \`ctx, cancel := context.WithTimeout(parent, 5*time.Second)\`, the runtime attaches a timer and, if the parent is a cancelable context created by the \`context\` package, registers the child in that parent until the child is canceled. \`context.Background()\` is never canceled and has no such children map, but an uncancelled derived context still keeps its timer and remains reachable for as long as something references it. If the operation finishes in 20 ms and you never call \`cancel()\`, that timer and child stay retained until the 5-second deadline expires (or, for \`WithCancel\`, until the parent is canceled, which never happens if the parent is \`Background()\` and lives as long as the server). The official docs put it directly: failing to call the \`CancelFunc\` leaks the child and its children until the parent is canceled, and \`go vet\` checks this with its \`lostcancel\` analyzer. **Always call \`defer cancel()\` immediately after creating a cancellable context.**

### Leak 4: Background \`time.Ticker\` loop without an exit path

\`\`\`go
// LEAK: goroutine has no way to exit when the component shuts down.
func startRefreshBroken(interval time.Duration) {
	ticker := time.NewTicker(interval)
	go func() {
		for range ticker.C {
			refreshCache()
		}
	}()
}
\`\`\`

**Version note (Go 1.23+):** Before Go 1.23, an unstopped \`time.Timer\` was not garbage-collected until after it had fired, an unstopped \`time.Ticker\` was *never* garbage-collected, and timer channels had a 1-element buffer that could deliver stale ticks after \`Reset\`/\`Stop\`. Starting in **Go 1.23**, when the main module's \`go.mod\` \`go\` line is 1.23.0 or later, \`Timer\` and \`Ticker\` values that are no longer referenced become eligible for garbage collection immediately, even if \`Stop\` was not called. Their channels are now synchronous (\`cap\` returns 0), so after \`Reset\` or \`Stop\` no stale value prepared before that call is sent or received. \`GODEBUG=asynctimerchan=1\` restores the old asynchronous channel behavior. The same change fixes a related pattern: \`time.After\` inside a \`for\`/\`select\` loop used to leave each unused timer alive until it fired, so a loop that usually took the other branch could accumulate timers; since Go 1.23 an unreferenced timer can be collected before it fires. **However, Go 1.23 does NOT save you from the goroutine leak above:** as long as the goroutine is blocked in \`for range ticker.C\`, it still holds a live reference to \`ticker\`, so both the goroutine and the ticker live forever. Always pass a \`context.Context\`, \`defer ticker.Stop()\`, and \`select\` on \`<-ctx.Done()\`:

\`\`\`go
func startRefreshFixed(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				refreshCache(ctx)
			}
		}
	}()
}
\`\`\`

### Leak 5: Unbounded fan-out per request (and a note on Go 1.22 loop variables)

Launching \`go handle(item)\` inside a loop over untrusted or large input without a semaphore or worker pool can spawn tens of thousands of goroutines simultaneously, piling up memory and starving downstream databases. Bound concurrency explicitly (covered in Chapter 7).

**Version note (Go 1.22+):** In older Go versions, the variables declared by a \`for\` loop were created once and updated by each iteration. Capturing one inside a goroutine closure (\`for _, item := range items { go func() { work(item) }() }\`, and equally \`for i := 0; i < n; i++ { go func() { work(i) }() }\`) was a classic bug: besides the data race between the loop update and the goroutines, every goroutine could observe the **last** value of the loop variable. Since **Go 1.22**, each iteration creates new loop variables, but only for packages in a module whose \`go.mod\` declares \`go 1.22\` or later. The \`go vet\` \`loopclosure\` analyzer reports this pattern for code whose language version is Go 1.21 or earlier. It is still worth knowing if you maintain older codebases or get asked about it in an interview.


### Deadlocks: the runtime only reports the global case

When every goroutine in the program is blocked and none can make progress, the runtime stops the program with \`fatal error: all goroutines are asleep - deadlock!\`. That check is global. A **partial deadlock** inside a server is different: one goroutine, or a small group, is stuck forever, for example two goroutines each waiting for a lock the other holds, or a goroutine waiting on a channel nobody will ever send to, while the rest of the server keeps handling requests. The runtime does not detect that case. The stuck goroutines are never garbage-collected, so a partial deadlock shows up as a goroutine leak, and anything those goroutines hold, such as a mutex or a database connection, stays held. This is why leak detection (Chapter 9) matters for deadlocks too: \`pprof\` goroutine dumps that show goroutines blocked for many minutes are often how a partial deadlock is found.

## 6. Context: cancellation propagation, timeouts, and rules

The \`context\` package is Go's standard mechanism for carrying **deadlines**, **cancellation signals**, and request-scoped values across API boundaries and goroutine trees.

### How cancellation actually works

A \`context.Context\` forms a parent-child tree:

- **\`context.Background()\`:** Root context for \`main\`, initialization, and top-level tests.
- **\`context.TODO()\`:** Placeholder when you do not yet know which context to pass.
- **\`context.WithCancel(parent)\`:** Returns a child context and a \`cancel\` function. Calling \`cancel()\` closes the child's \`Done()\` channel (and recursively cancels all of its descendants).
- **\`context.WithTimeout(parent, d)\` / \`WithDeadline(parent, t)\`:** Same as \`WithCancel\`, plus automatic cancellation when the clock reaches the deadline.
- **\`context.WithCancelCause\` (Go 1.20), \`WithDeadlineCause\` / \`WithTimeoutCause\` (Go 1.21):** Lets you attach a custom underlying error reason that callers can inspect via \`context.Cause(ctx)\` instead of only seeing \`context.Canceled\` or \`context.DeadlineExceeded\`.
- **\`context.AfterFunc(ctx, f)\` (Go 1.21+):** Registers a callback \`f\` to run in its own goroutine once \`ctx\` is done—useful for bridging cancellation to non-context-aware APIs (like closing a custom connection) without manually spawning a watcher goroutine.

Why does \`ctx.Done()\` work so cleanly for broadcasting to 100 goroutines at once? Because **closing a channel unblocks every goroutine receiving from it simultaneously**. Once closed, \`<-ctx.Done()\` returns immediately on every read, and \`ctx.Err()\` returns either \`context.Canceled\` or \`context.DeadlineExceeded\`.

### Non-negotiable context rules

From the official \`context\` package documentation:

1. **Pass \`ctx context.Context\` as the first parameter** of any function doing I/O, waiting, or spawning goroutines. Never store a \`Context\` inside a struct. \`http.Request\` does hold a context, but that is a historical compatibility exception, because \`context\` arrived after the \`Request\` struct and adding a context parameter would have broken existing code. It is not a pattern to copy.
2. **Always \`defer cancel()\`** immediately after calling \`WithCancel\`, \`WithTimeout\`, or \`WithDeadline\`.
3. **Cancellation is cooperative, not preemptive:** Go cannot forcibly kill a goroutine from the outside (doing so would leave mutexes locked and state half-mutated). Your goroutines *must* check \`ctx.Done()\` in \`select\` loops and pass \`ctx\` down to \`http.NewRequestWithContext\`, \`db.QueryContext\`, and Redis/gRPC calls so those calls abort promptly.
4. **In HTTP servers, start from \`r.Context()\`:** For an incoming server request, \`r.Context()\` is canceled when the client's connection closes, when the request is canceled (with HTTP/2), or when \`ServeHTTP\` returns. The \`http.Server\` timeouts \`ReadTimeout\` and \`WriteTimeout\` are connection I/O deadlines; they do not themselves cancel that context. To give a handler its own deadline, wrap it with \`http.TimeoutHandler\`, which runs the handler with a context derived from \`r.Context()\` that is canceled when the time limit expires, or derive one yourself with \`context.WithTimeout\`. Passing that context down lets you abort downstream DB queries and sub-goroutines instead of wasting resources on a dead or expired request.

## 7. Structured concurrency: WaitGroup, errgroup, and worker pools

Spawning goroutines is easy; **joining** them cleanly, propagating errors, and bounding concurrency is what makes production Go reliable.

### \`sync.WaitGroup\`

\`sync.WaitGroup\` waits for a collection of goroutines to finish. Its rules are strict:

- Call \`wg.Add(1)\` **before** the \`go\` statement—never inside the newly launched goroutine, or \`wg.Wait()\` may return before the goroutine even starts.
- Always \`defer wg.Done()\` at the top of the goroutine so panics or early returns still decrement the counter.
- Pass \`*sync.WaitGroup\` by pointer, never by value.

**Version note (Go 1.25+):** Go 1.25 introduced \`wg.Go(func())\`, which wraps \`wg.Add(1)\` + \`go func() { defer wg.Done(); f() }()\` into a single call, eliminating mismatched \`Add\`/\`Done\` bugs. Go 1.25 also added a \`waitgroup\` analyzer to \`go vet\` that catches misplaced \`wg.Add\` calls inside goroutines.

\`\`\`go
// Go 1.25+ style:
var wg sync.WaitGroup
for _, job := range jobs {
	wg.Go(func() {
		process(ctx, job)
	})
}
wg.Wait()
\`\`\`

### \`golang.org/x/sync/errgroup\`

In real backend code, concurrent subtasks usually return errors, and if one fails you want to **cancel the sibling goroutines** rather than wait for them to finish useless work. \`errgroup\` extends \`WaitGroup\` with three killer features:

1. **Error propagation + sibling cancellation:** \`g, ctx := errgroup.WithContext(parentCtx)\` creates a derived context that is automatically canceled the moment *any* goroutine returns a non-nil error (or when \`g.Wait()\` returns).
2. **Bounded concurrency via \`g.SetLimit(n)\`:** Limits the number of active goroutines in the group to at most \`n\`. When \`n\` goroutines are active, \`g.Go(...)\` blocks until a slot frees up. (There is also \`g.TryGo(...)\` if you want non-blocking rejection.)
3. **Clean join:** \`g.Wait()\` blocks until all goroutines return, then returns the **first non-nil error**.

\`\`\`go
func fetchAllProfiles(ctx context.Context, ids []string) ([]Profile, error) {
	g, ctx := errgroup.WithContext(ctx)
	g.SetLimit(8) // at most 8 concurrent requests

	// Pre-allocate slice: each goroutine writes to its own unique index i,
	// so no mutex is needed for the slice elements!
	results := make([]Profile, len(ids))

	for i, id := range ids {
		g.Go(func() error {
			// Respect cancellation before starting work
			if err := ctx.Err(); err != nil {
				return err
			}
			p, err := fetchProfile(ctx, id)
			if err != nil {
				return fmt.Errorf("profile %s: %w", id, err)
			}
			results[i] = p
			return nil
		})
	}

	if err := g.Wait(); err != nil {
		return nil, err
	}
	return results, nil
}
\`\`\`

**Two \`errgroup\` gotchas interviewers love to ask about:**
- **Do not reuse the derived \`ctx\` after \`g.Wait()\`:** \`errgroup.WithContext\` cancels \`ctx\` as soon as \`g.Wait()\` returns—even when all tasks succeeded! Passing that \`ctx\` to subsequent code will fail immediately with \`context.Canceled\`.
- **Only the first error is returned:** If you need *all* errors (not fail-fast), collect them into a pre-allocated \`[]error\` indexed by \`i\` (or a mutex-protected slice) and combine them with \`errors.Join(errs...)\`.

### Worker pools vs. bounded \`errgroup\` / semaphores

When should you build a fixed **worker pool** (N long-lived goroutines reading from a \`jobs\` channel) versus using \`errgroup.SetLimit(N)\` or a **buffered-channel semaphore** (\`sem := make(chan struct{}, N)\`)?

- **Use \`errgroup.SetLimit(N)\`** for bounded per-request fan-out (e.g., fetching 50 items during one HTTP request). It is shorter, handles cancellation automatically, and has no channel closing ceremony.
- **Use a fixed worker pool** when you have a continuous stream of background jobs (like consuming from a queue or processing webhooks), want to reuse per-worker resources, or want steady backpressure with a bounded queue.
- **Use a buffered-channel semaphore** (\`sem <- struct{}{}\` before work, \`defer func() { <-sem }()\`) when you want to cap concurrency across independent callers without an \`errgroup\`—making sure you \`select\` on \`<-ctx.Done()\` when acquiring a slot so canceled callers do not block forever waiting for a token.

### A panic in a goroutine crashes the whole process

A panic is not contained by the goroutine that caused it in the way an error is. When a function calls \`panic\`, its deferred functions run, then the panic continues to its caller, and so on until every function in **that goroutine** has stopped. If nothing recovers it, the program terminates. It does not matter that other goroutines, including the one serving HTTP requests, are healthy: an unrecovered panic in any goroutine crashes the whole process.

\`recover\` only stops a panic under two conditions, both documented for the built-in: it must be called **inside a deferred function** (not by a function that the deferred function calls), and it only sees panics of the **same goroutine**. A \`defer\` in the goroutine that started the worker cannot recover a panic inside the worker:

\`\`\`go
// Does NOT protect the process: recover runs in the parent goroutine,
// while the panic unwinds the child goroutine.
go func() {
	defer func() { recover() }()
	go handleJob(job) // a panic in here still crashes the program
}()
\`\`\`

A long-running worker therefore needs the recovery at its own boundary, inside the goroutine that runs the job. The wrapper logs the panic (with a stack trace), marks the job as failed so it is not silently lost, and lets the worker pick up the next job:

\`\`\`go
func safeHandleJob(job Job) {
	defer func() {
		if p := recover(); p != nil {
			log.Printf("job %s panicked: %v\\n%s", job.ID, p, debug.Stack())
			markJobFailed(job, fmt.Sprint(p))
		}
	}()
	handleJob(job)
}

func runWorker(jobs <-chan Job) {
	for job := range jobs {
		safeHandleJob(job) // one bad job cannot take down the worker
	}
}
\`\`\`

Two cautions. Recovering is for keeping a worker alive after an unexpected failure, not for ordinary error handling: expected failures should still be returned as \`error\` values. And a recovered panic can leave shared state half-updated if the panicking code held no lock or released it mid-update, so mark the job failed and avoid continuing to use data the job may have corrupted.

**Bridge to your project:** in EduNex you wrote a \`safeHandleJob\` with this role, a worker wrapper that recovers from panics and marks the job as failed. That is a concrete story to tell when an interviewer asks what happens if a goroutine panics.

## 8. Graceful shutdown: stopping a service with workers without losing work

Preventing leaks is about goroutines that should have stopped but did not. Shutdown is the planned version of the same problem: when the process receives \`SIGTERM\` (a deploy, a container stop) or \`SIGINT\` (Ctrl+C), you want to stop taking new work, let in-flight work finish, and exit before the platform loses patience and kills the process.

The standard building blocks are:

1. **Turn the signal into a context cancellation** with \`signal.NotifyContext(parent, os.Interrupt, syscall.SIGTERM)\`. It returns a context that is canceled when one of those signals arrives, plus a \`stop\` function that unregisters the signal handling. Calling \`stop\` matters: after \`NotifyContext\`, a later interrupt no longer triggers the default behavior of exiting, until \`stop\` is called. So if shutdown hangs, a second signal can still terminate the process once \`stop\` has restored the default.
2. **Stop accepting new HTTP requests** with \`srv.Shutdown(shutdownCtx)\`. Shutdown closes the listeners, closes idle connections, and then waits for active connections to finish their in-flight requests and become idle. If \`shutdownCtx\` expires first, it returns the context's error. It does not close hijacked connections such as WebSockets. While this runs, \`ListenAndServe\` returns \`http.ErrServerClosed\`, which is the normal shutdown result, not a failure.
3. **Stop accepting new jobs and drain the workers.** After the HTTP server has stopped, no handler can enqueue more jobs, so it is safe to \`close(jobs)\`. Close \`jobs\` only after \`Shutdown\` returns nil. If it timed out, handlers may still be sending, and closing the channel would panic. Each worker's \`for job := range jobs\` loop then finishes the jobs already in the queue and returns. \`wg.Wait()\` returns when every worker has exited.
4. **Bound the whole drain with a deadline.** Use one \`context.WithTimeout\` for shutdown and wait for the workers in a \`select\` against that deadline, so a stuck job cannot block exit forever. Jobs still unfinished when the deadline hits should be left in a durable queue or marked for retry, not assumed done.

\`\`\`go
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	jobs := make(chan Job, 64)
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs { // returns after jobs is closed and drained
				safeHandleJob(job)
			}
		}()
	}

	srv := &http.Server{
		Addr: ":8080",
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			select {
			case jobs <- Job{ID: r.URL.Query().Get("id")}:
				w.WriteHeader(http.StatusAccepted)
			case <-r.Context().Done():
			}
		}),
	}
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("server error: %v", err)
			stop() // fall through to shutdown on a real listen error
		}
	}()

	<-ctx.Done() // wait for SIGINT or SIGTERM
	stop()       // restore default signal behavior, so a second signal can force exit
	log.Print("shutting down")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	// 1. Stop accepting requests and let in-flight handlers finish.
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("http shutdown: %v", err)
		// handlers may still be running and could send on jobs: do not close it
		log.Print("exiting without draining; unfinished jobs must be retried from durable storage")
		return // returning from main exits the process and ends all workers
	}

	// 2. No handler can enqueue anymore: close the queue so workers drain it.
	close(jobs)

	// 3. Wait for workers, but not past the shutdown deadline.
	drained := make(chan struct{})
	go func() {
		wg.Wait()
		close(drained)
	}()
	select {
	case <-drained:
		log.Print("workers drained")
	case <-shutdownCtx.Done():
		log.Print("deadline reached before workers drained")
	}
}
\`\`\`

In this example, if \`Shutdown\` returns an error, \`main\` logs it and returns without closing \`jobs\`. Returning from \`main\` exits the process, which ends the remaining handlers and workers. Any jobs left unfinished in memory are lost, so they need to be stored durably and retried, as described in step 4.

In the interview, the order is the point: signal, then stop accepting, then drain, then exit, all under a deadline. Mentioning that in-flight jobs are finished or safely retried is what shows you would not lose work.

## 9. Finding races and leaks: \`-race\`, \`goleak\`, \`synctest\`, and \`pprof\`

Good concurrency design is half the job; proving your code stays safe as it evolves is the other half.

### The Go Data Race Detector (\`go test -race\`)

Go ships with a built-in dynamic race detector powered by the ThreadSanitizer (TSan) C/C++ runtime library. You enable it with:

\`\`\`bash
go test -race ./...
\`\`\`

When executed, the instrumented binary tracks memory accesses and happens-before synchronization events at runtime. If two goroutines access the same memory address concurrently with at least one write and no happens-before edge between them, it prints a detailed \`WARNING: DATA RACE\` report showing the exact stack traces of both conflicting accesses and where each goroutine was spawned.

**Know its costs and blind spots (classic interview follow-up):**
- **Runtime overhead:** According to the official Go docs, \`-race\` typically increases **memory usage by 5–10x** and **execution time by 2–20x**. The official docs say the race detector requires \`cgo\` to be enabled, and on non-Darwin systems it also requires an installed C compiler. That is why teams run \`go test -race ./...\` in **CI and local development** (and occasionally on a single canary instance in staging/prod), rather than deploying \`-race\` binaries across an entire production fleet.
- **It only detects races on code paths that actually execute concurrently during the run.** If your test runs single-threaded or never triggers an error branch, \`-race\` will not see a data race hiding there. Write concurrent tests that deliberately hammer shared state from multiple goroutines.
- **It catches data races, NOT logical race conditions** (like the check-then-act bug in Chapter 2) and **NOT goroutine leaks**.

### Catching goroutine leaks in tests: \`go.uber.org/goleak\` and \`testing/synctest\`

- **\`go.uber.org/goleak\`:** Inspects active goroutine stacks at the end of a test and fails the test if any unexpected goroutine is still running. Add \`defer goleak.VerifyNone(t)\` to individual tests or \`goleak.VerifyTestMain(m)\` in \`TestMain\` for package-wide leak protection in CI.
- **\`testing/synctest\` (Go 1.25+):** Runs concurrent tests inside an isolated "bubble" with a **virtualized fake clock**. The API is \`synctest.Test(t, func(t *testing.T) { ... })\`; the experimental \`synctest.Run\` from Go 1.24 is gone from the current package. Inside the bubble, the fake clock advances instantaneously only when every goroutine in the bubble is **durably blocked**, meaning it is blocked and can only be unblocked by another goroutine in the same bubble. The operations that durably block a goroutine are: a blocking send or receive on a channel created within the bubble; a blocking \`select\` where every case is a channel created within the bubble; \`sync.Cond.Wait\`; \`sync.WaitGroup.Wait\`, when \`sync.WaitGroup.Add\` was called within the bubble; and \`time.Sleep\`. Other blocking operations are not durably blocking, in particular locking a \`sync.Mutex\` or \`sync.RWMutex\`, blocking on I/O such as reading from a network socket, and system calls, because something outside the bubble can unblock them. That is why a test that waits on a real network socket does not work inside the bubble. \`synctest.Wait()\` waits until all other goroutines in the bubble are durably blocked, which replaces flaky \`time.Sleep\` calls in concurrency tests with fast, deterministic assertions.

### Diagnosing goroutine leaks in production: \`pprof\`

In production, your first line of defense is **observability**: export \`runtime.NumGoroutine()\` as a metric (e.g., Prometheus) and alert on a monotonic upward trend that never drops back to baseline between traffic spikes.

When you see goroutine count climbing, inspect the live goroutine profile via \`net/http/pprof\` (exposed on an internal/admin port, never public):

- **\`GET /debug/pprof/goroutine?debug=1\`:** Aggregates goroutines by identical stack trace, sorted by count. A leak jumps out immediately—e.g., \`4,812 @ 0x... chan send at mypkg.fetchSlow.func1\`.
- **\`GET /debug/pprof/goroutine?debug=2\`:** Prints full raw stack traces of every goroutine, including **how long each goroutine has been blocked** (e.g., \`[chan receive, 47 minutes]\`), which makes stuck goroutines unmistakable.
- You can also diff two snapshots with \`go tool pprof -diff_base=before.pb.gz after.pb.gz\` to isolate exactly which call site is growing over time.

## 10. How to answer Q1 in an interview

When an interviewer asks: *"In Go, how do you handle concurrency safely using goroutines and channels, and how do you prevent goroutine leaks or race conditions?"*, aim for a structured **60 to 90 second** answer that hits four pillars without rambling:

1. **Frame goroutines as managed resources, not free fire-and-forget tasks:** Acknowledge that goroutines are lightweight (~2 KB initial stack, multiplexed by the runtime scheduler), so they scale well—*only* if every goroutine has a clear exit path and bounded concurrency.
2. **Lifecycle & leak prevention:** Explain that you never spawn a goroutine without knowing how it stops. You propagate \`context.Context\` (\`WithTimeout\` / \`WithCancel\` with \`defer cancel()\`), listen on \`<-ctx.Done()\` inside \`select\` loops, ensure only senders close channels, and use buffered result channels (cap 1) when racing against a timeout so a timed-out goroutine never blocks forever on send.
3. **Synchronization & choosing the right tool:** Explain how you join work with \`sync.WaitGroup\` or \`errgroup.WithContext\` (plus \`SetLimit\` to cap concurrency and cancel siblings on first error), and how you avoid data races by picking channels for ownership transfer/pipelines and \`sync.Mutex\` / \`sync.RWMutex\` for protecting shared struct state or caches.
4. **Verification & production safety:** Mention running \`go test -race ./...\` in CI (noting it's dynamic analysis with ~5–10x memory overhead, so it catches executed data races, not logical race conditions), using \`goleak\` in tests, and monitoring \`runtime.NumGoroutine()\` + \`pprof\` goroutine profiles in production.

### Example 75-second spoken answer

> "In Go, goroutines are cheap to start—they begin with a small stack and are multiplexed by the runtime scheduler—but they aren't free. If a goroutine blocks forever on a channel or a missing timeout, the garbage collector won't reclaim it, so it leaks memory along with anything on its stack.
>
> So my first rule is to never start a goroutine without a clear stop condition. In HTTP services and backend workers, I thread \`context.Context\` through with \`WithTimeout\` or \`WithCancel\` and always \`defer cancel()\`. Inside goroutines, I \`select\` on \`<-ctx.Done()\` alongside channel operations, and if I'm racing a goroutine against a timeout, I buffer the result channel with capacity 1 so the sender can exit even if the caller already gave up. I also stick to sender-side channel closing so receivers never trigger a send-on-closed panic.
>
> For coordination, I use \`errgroup.WithContext\` with \`SetLimit\` when I need bounded fan-out and fail-fast cancellation across subtasks, or \`sync.WaitGroup\` when I just need to join work. For shared state—like an in-memory cache or map—I prefer \`sync.Mutex\` or \`sync.RWMutex\` over forcing a channel, and reserve channels for passing ownership, pipelines, or signaling.
>
> Finally, I run \`go test -race\` in CI to catch data races before merge—keeping in mind it only flags paths exercised by tests and doesn't catch logical race conditions—and I use \`goleak\` in tests plus \`runtime.NumGoroutine\` and \`pprof\` goroutine dumps if I ever need to track down a leak in production."

### Common interviewer traps to avoid
- Saying "channels are always better than mutexes" (experienced Go engineers know mutexes are often cleaner for shared state).
- Saying "the garbage collector cleans up blocked goroutines" (it never does—blocked goroutines are GC roots).
- Confusing data races with race conditions, or claiming \`-race\` proves your code is race-free.
- Forgetting \`defer cancel()\` or calling \`wg.Add(1)\` inside the goroutine instead of before \`go\`.`,
  sources: [
      {
          "title": "The Go Memory Model",
          "author": "The Go Team",
          "url": "https://go.dev/ref/mem",
          "type": "doc"
      },
      {
          "title": "Effective Go: Concurrency",
          "author": "The Go Team",
          "url": "https://go.dev/doc/effective_go#concurrency",
          "type": "doc"
      },
      {
          "title": "Go Concurrency Patterns: Pipelines and cancellation",
          "author": "Sameer Ajmani (The Go Blog)",
          "url": "https://go.dev/blog/pipelines",
          "type": "article"
      },
      {
          "title": "Go Concurrency Patterns: Context",
          "author": "Sameer Ajmani (The Go Blog)",
          "url": "https://go.dev/blog/context",
          "type": "article"
      },
      {
          "title": "Share Memory By Communicating",
          "author": "Andrew Gerrand (The Go Blog)",
          "url": "https://go.dev/blog/codelab-share",
          "type": "article"
      },
      {
          "title": "Data Race Detector",
          "author": "The Go Team",
          "url": "https://go.dev/doc/articles/race_detector",
          "type": "doc"
      },
      {
          "title": "Package errgroup",
          "author": "Go Authors (golang.org/x/sync/errgroup)",
          "url": "https://pkg.go.dev/golang.org/x/sync/errgroup",
          "type": "doc"
      },
      {
          "title": "Never start a goroutine without knowing how it will stop",
          "author": "Dave Cheney",
          "url": "https://dave.cheney.net/2016/12/22/never-start-a-goroutine-without-knowing-how-it-will-stop",
          "type": "article"
      },
      {
          "title": "Package goleak",
          "author": "Uber (go.uber.org/goleak)",
          "url": "https://pkg.go.dev/go.uber.org/goleak",
          "type": "doc"
      },
      {
          "title": "Go 1.23 Release Notes (Timer and Ticker changes)",
          "author": "The Go Team",
          "url": "https://go.dev/doc/go1.23",
          "type": "doc"
      },
      {
          "title": "Go 1.25 Release Notes (WaitGroup.Go, container-aware GOMAXPROCS, testing/synctest)",
          "author": "The Go Team",
          "url": "https://go.dev/doc/go1.25",
          "type": "doc"
      },
      {
          "title": "Package context",
          "author": "The Go Team",
          "url": "https://pkg.go.dev/context",
          "type": "doc"
      },
      {
          "title": "Package sync",
          "author": "The Go Team",
          "url": "https://pkg.go.dev/sync",
          "type": "doc"
      },
      {
          "title": "Package os/signal",
          "author": "The Go Team",
          "url": "https://pkg.go.dev/os/signal",
          "type": "doc"
      },
      {
          "title": "Package net/http",
          "author": "The Go Team",
          "url": "https://pkg.go.dev/net/http",
          "type": "doc"
      },
      {
          "title": "Contexts and structs",
          "author": "Jean Barkhuysen, Matt T. Proud (The Go Blog)",
          "url": "https://go.dev/blog/context-and-structs",
          "type": "article"
      },
      {
          "title": "Package testing/synctest",
          "author": "The Go Team",
          "url": "https://pkg.go.dev/testing/synctest",
          "type": "doc"
      },
      {
          "title": "Go 1.22 Release Notes (per-iteration loop variables)",
          "author": "The Go Team",
          "url": "https://go.dev/doc/go1.22",
          "type": "doc"
      }
  ],
  videos: [
      {
          "title": "Concurrency is not Parallelism by Rob Pike",
          "channel": "The Go Blog",
          "url": "https://go.dev/blog/waza-talk"
      },
      {
          "title": "Google I/O 2012 - Go Concurrency Patterns",
          "channel": "Google for Developers",
          "url": "https://www.youtube.com/watch?v=f6kdp27TYZs",
          "duration": "51:27"
      },
      {
          "title": "GopherCon 2018: Rethinking Classical Concurrency Patterns - Bryan C. Mills",
          "channel": "Gopher Academy",
          "url": "https://www.youtube.com/watch?v=5zXAHh5tJqQ"
      },
      {
          "title": "GopherCon 2018: The Scheduler Saga - Kavya Joshi",
          "channel": "Gopher Academy",
          "url": "https://www.youtube.com/watch?v=YHRO5WQGh0k",
          "duration": "30:48"
      }
  ],
  interviewQuestion: {
    question: "In Go, how do you handle concurrency safely using goroutines and channels, and how do you prevent goroutine leaks or race conditions?",
    tips: `- Não fica só no básico de "boto 'go func()' e pronto". Explica que goroutine em Go é leve, mas se ficar bloqueada esperando canal sem fechar ou sem contexto de cancelamento, ela vaza memória no servidor.
- Cita o uso de \`context.WithTimeout\` ou \`context.WithCancel\` pra controlar ciclo de vida da goroutine.
- Fala de \`sync.WaitGroup\` pra sincronizar término de tarefas e \`sync.Mutex\` / \`sync.RWMutex\` pra evitar race condition quando compartilha ponteiro ou memória.
- Se te apertarem com ferramentas, solta que roda os testes com a flag \`-race\` (\`go test -race\`) pra pegar race conditions no CI antes de ir pra prod.

Note: in the interview, say *data races*. \`-race\` detects data races, not logical race conditions (see chapter 2).`,
  },
  followUps: [
    {
      question: "What is the difference between a data race and a race condition? Can you have a race condition without a data race?",
      answerOutline: `- A data race is a memory-level bug: two goroutines access the same memory location concurrently, at least one writes, and there is no happens-before synchronization. In Go this can corrupt maps/slices/interfaces or crash the runtime.
- A race condition is a logic/timing bug where correctness depends on non-deterministic goroutine scheduling.
- Yes, you can have a race condition with zero data races—for example, a check-then-act bank withdrawal that acquires and releases a mutex separately for Balance() and Debit().
- \`go test -race\` detects data races, not higher-level race conditions; fixing race conditions requires making the whole invariant atomic under one lock or serialized owner.`,
    },
    {
      question: "When do you choose a sync.Mutex over a channel, and vice versa?",
      answerOutline: `- Use \`sync.Mutex\` (or \`sync.RWMutex\` when reads heavily dominate non-trivial critical sections) to protect internal state of a struct, such as an in-memory cache, registry, or multi-field invariant. It avoids spawning an extra goroutine just to guard a map.
- Use channels to transfer ownership of data between stages (pipelines), distribute work to workers, or signal lifecycle/cancellation events.
- Keep mutex critical sections short—never hold a lock across network or DB I/O—and never copy a mutex after first use.
- For single counters or immutable config pointers, \`sync/atomic\` (\`atomic.Int64\`, \`atomic.Pointer[T]\`) is often even simpler.`,
    },
    {
      question: "What happens if you send on a closed channel, receive from a closed channel, close a channel twice, or use a nil channel?",
      answerOutline: `- Sending on a closed channel panics; closing an already-closed channel or a nil channel also panics.
- Receiving from a closed channel never blocks—it immediately returns the element's zero value (and \`ok == false\` in the two-value form \`v, ok := <-ch\`).
- Sending or receiving on a \`nil\` channel blocks forever. Inside a \`select\`, setting a channel variable to \`nil\` is an idiomatic trick to disable that case once a channel closes.
- Rule of thumb: only the sender (or a coordinator after \`wg.Wait()\`) should close a channel, never the receiver.`,
    },
    {
      question: "How does errgroup.WithContext differ from sync.WaitGroup, and what are its gotchas?",
      answerOutline: `- \`sync.WaitGroup\` only counts goroutines and waits for them to finish; it has no built-in error handling, cancellation, or concurrency limit.
- \`errgroup.WithContext(ctx)\` adds fail-fast cancellation (the first non-nil error cancels the derived context for sibling goroutines), returns that first error from \`Wait()\`, and supports \`SetLimit(n)\` to cap active goroutines.
- Gotcha 1: the derived \`ctx\` is canceled when \`g.Wait()\` returns—even on success—so never reuse it after \`Wait()\`.
- Gotcha 2: \`g.Wait()\` only returns the first error; if you need all errors, store them per index or behind a mutex and use \`errors.Join\`.`,
    },
    {
      question: "What does go test -race miss, and why don't teams run -race on all production instances?",
      answerOutline: `- \`-race\` is dynamic analysis (ThreadSanitizer): it only detects data races along code paths that actually execute concurrently during the test run. Untested branches or sequential tests hide races.
- It does not detect logical race conditions (like check-then-act across separate locks), deadlocks, or goroutine leaks.
- Runtime overhead is steep: roughly 5–10x memory and 2–20x CPU. The official docs say the race detector requires \`cgo\` to be enabled, and on non-Darwin systems it also requires an installed C compiler.
- Therefore, teams run \`go test -race ./...\` in CI and local dev, and at most on an isolated canary instance in staging/prod rather than the whole fleet.`,
    },
    {
      question: "How would you detect and diagnose a goroutine leak in production?",
      answerOutline: `- Track \`runtime.NumGoroutine()\` as a time-series metric and alert when the baseline climbs monotonically instead of returning after traffic peaks.
- Fetch \`/debug/pprof/goroutine?debug=1\` (on an internal admin port) to see goroutines grouped by identical stack trace and sorted by count—the leaking call site usually dominates the top entry.
- Use \`/debug/pprof/goroutine?debug=2\` to inspect full stacks including how many minutes each goroutine has been blocked (e.g., \`[chan send, 34 minutes]\`).
- Diff two profiles over time with \`go tool pprof -diff_base\` to confirm which stack is actively growing, then add a \`goleak\` regression test for that path.`,
    },
    {
      question: "How do you bound concurrency when processing 10,000 items against an external API or database?",
      answerOutline: `- Never spawn 10,000 goroutines at once—that exhausts DB pools, file descriptors, and downstream rate limits.
- For a finite batch inside one operation, use \`errgroup.WithContext(ctx)\` with \`g.SetLimit(N)\` (e.g., 8–20 workers) so \`g.Go\` blocks when N goroutines are active and cancels on error or timeout.
- For a continuous stream of jobs, use a fixed worker pool (N goroutines reading from a bounded \`jobs\` channel) with \`select\` on \`<-ctx.Done()\`.
- Alternatively, use a buffered channel of size N as a semaphore, acquiring a slot inside a \`select\` with \`<-ctx.Done()\` so canceled requests do not pile up waiting for tokens.`,
    },
    {
      question: "In a timeout pattern where a worker goroutine sends its result on a channel, why does an unbuffered channel leak and how do you fix it?",
      answerOutline: `- If the caller exits via \`case <-ctx.Done():\` before the worker finishes, nobody is left to read from the unbuffered result channel.
- When the worker later executes \`ch <- result\`, it blocks forever because an unbuffered send requires a simultaneous receiver—and Go's GC will never collect a blocked goroutine.
- Fix: give the result channel a buffer of 1 (\`make(chan Result, 1)\`) so the worker can send once and immediately return, allowing both the goroutine and the channel to be garbage-collected.
- Also pass \`ctx\` into the underlying work (HTTP/DB call) so the worker aborts early instead of wasting CPU and I/O after the caller has moved on.`,
    },
    {
      question: "What happens if a goroutine panics?",
      answerOutline: `- An unrecovered panic is not limited to that goroutine: once the panic has unwound every function in the goroutine, the whole program terminates, even if other goroutines are healthy.
- \`recover\` only works inside a deferred function, and only for a panic in the same goroutine. A recover deferred by the goroutine that started the worker does not catch a panic inside the worker.
- Long-running workers should recover at their own boundary: log the panic and stack, mark the job as failed, and continue with the next job. In EduNex, \`safeHandleJob\` is a worker wrapper that does exactly this.
- Use recovery to keep a worker alive after an unexpected failure, not as a substitute for returning errors. A recovered panic may have left shared state half-updated.`,
    },
    {
      question: "How do you shut down a service with workers without losing work?",
      answerOutline: `- Turn \`SIGINT\`/\`SIGTERM\` into cancellation with \`ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)\`. Call \`stop\` when shutdown begins so a second signal can force exit.
- Call \`srv.Shutdown\` with a context that has a deadline: it stops accepting new connections and waits for in-flight requests to finish, returning the context error if the deadline expires.
- After the server has stopped, no handler can enqueue more jobs, so close the jobs channel. Workers finish the jobs already queued and return, and \`wg.Wait()\` tells you they are done.
- Close \`jobs\` only after \`Shutdown\` returns nil. If it timed out, handlers may still be sending, and closing the channel would cause a panic on the send.
- Wait for that drain in a \`select\` against the shutdown deadline. Work that cannot finish in time should remain in a durable queue or be retried, not dropped silently.`,
    },
  ],
  exercise: `## Exercise: Break it, detect it, bound it, and prove it doesn't leak

Create a small Go package (e.g., \`concurrency_lab\`) with tests and work through these four steps:

1. **Trigger a real data race:** Write a function \`CollectUnsafe(n int) []int\` that spawns \`n\` goroutines all appending to the same slice without synchronization. Run \`go test -race ./...\` and read the \`WARNING: DATA RACE\` stack trace to see both conflicting accesses and where the goroutines were created.
2. **Fix it two ways:**
   - First, protect the slice with \`sync.Mutex\` (and try pre-allocating \`res := make([]int, n)\` where each goroutine writes only to \`res[i]\`, noting why no mutex is needed when indices are disjoint).
   - Second, pass results over a channel with proper sender-side \`close\` coordinated by \`sync.WaitGroup\`.
3. **Add fail-fast cancellation and bounded concurrency with \`errgroup\`:** Implement \`FetchBatch(ctx context.Context, ids []string, limit int, fetch func(context.Context, string) (string, error)) ([]string, error)\` using \`errgroup.WithContext(ctx)\` and \`g.SetLimit(limit)\`. Write a test where one ID fails quickly and the other IDs use a slow stub that listens on \`<-ctx.Done()\`; assert that the slow stubs abort promptly instead of waiting for their full sleep duration, and that at most \`limit\` calls run concurrently (verify with an \`atomic.Int32\` high-water mark).
4. **Create and fix a goroutine leak:** Write the broken timeout wrapper using an unbuffered result channel, confirm \`runtime.NumGoroutine()\` (or \`goleak.VerifyNone(t)\`) catches the leak after a timeout, then fix it with a capacity-1 buffered channel + context propagation and watch the leak test pass.

### What "done" looks like
- \`go test -race -count=5 ./...\` passes cleanly with zero races and zero leaks.
- You can explain out loud why \`res[i] = val\` on a pre-allocated slice is race-free while \`append\` is not, why \`g.Wait()\` cancels the derived \`ctx\`, and why the capacity-1 buffer fixes the timeout leak.`,
  checklist: [
      {
          "id": "c1",
          "label": "Explain the difference between a data race and a logical race condition, with a concrete Go example of each"
      },
      {
          "id": "c2",
          "label": "Recite channel send/receive/close behavior for nil, open, and closed channels, and why only senders close"
      },
      {
          "id": "c3",
          "label": "Choose cleanly between sync.Mutex/RWMutex, sync/atomic, and channels—and justify the trade-off"
      },
      {
          "id": "c4",
          "label": "Identify and fix the 5 classic goroutine leak patterns (timeout send, unclosed receive, missing cancel, ticker loop, unbounded fan-out)"
      },
      {
          "id": "c5",
          "label": "Use context.WithTimeout/WithCancel + errgroup.WithContext + SetLimit for bounded, fail-fast structured concurrency"
      },
      {
          "id": "c6",
          "label": "Explain what go test -race catches and misses, and how to hunt a goroutine leak in tests (goleak) and production (pprof)"
      },
      {
          "id": "c7",
          "label": "Explain why a panic in a goroutine crashes the whole process and how a worker recovers at its boundary, and walk through graceful shutdown: signal, stop accepting, drain workers under a deadline"
      }
  ],
  sourceQuestion: 1,
};
