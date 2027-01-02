import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-concurrency-parallelism-gmp",
  moduleId: "go-interviews",
  title: "Concurrency vs parallelism and the GMP scheduler",
  summary: "Separate composition from multi-core execution, and explain Go’s GMP model versus Node’s event loop.",
  status: "researched",
  reading: `## 1. Concurrency vs parallelism: two different ideas

Interviewers ask this question because the two words are used interchangeably in everyday speech, and mixing them up usually means the candidate has not thought about what the runtime actually does.

The clearest framing comes from Rob Pike's talk *Concurrency is not parallelism* (Waza, 2012), summarized on the Go blog by Andrew Gerrand:

- **Concurrency is the composition of independently executing processes.** It is about *dealing with* lots of things at once. It is a way of structuring a program: breaking a problem into pieces that can make progress independently and communicate with each other.
- **Parallelism is the simultaneous execution of (possibly related) computations.** It is about *doing* lots of things at once. It is about execution: using several CPU cores at the same physical moment.

Pike's key point is that concurrency is a property of the **program's structure**, while parallelism is a property of the **execution**. A concurrent program may or may not run in parallel, depending on the hardware and the runtime.

### A kitchen analogy

Think of one cook preparing a meal with three dishes. The cook puts rice on the stove, and while it simmers, chops vegetables, then checks the oven. The cook is **dealing with** three dishes at once, switching between them whenever one is waiting. That is concurrency, with a single worker.

Now add two more cooks. The three cooks can chop, stir and bake **at the same time**. That is parallelism. Notice that the extra cooks only help if the work was already organized into independent dishes. If the recipe says "do step 2 only after step 1 finishes" and everything is one long chain, three cooks stand around. **Concurrency enables parallelism, but does not guarantee it.**

### Four combinations

| | Not parallel | Parallel |
|---|---|---|
| **Not concurrent** (one sequential flow) | A plain script that runs top to bottom on one core | Splitting one big array across cores with data parallelism, without structuring independent tasks |
| **Concurrent** (independent tasks) | A Node.js server handling 10,000 open connections on one JavaScript thread | A Go HTTP server handling 10,000 connections with goroutines spread across 8 cores |

The bottom-left cell surprises people: **you can have concurrency without parallelism**. Node.js is the classic example. It juggles thousands of connections concurrently, but your JavaScript callbacks run one at a time on a single thread.

### CPU-bound vs I/O-bound work

William Kennedy (Ardan Labs, *Scheduling in Go, Part III*) adds the distinction that decides whether concurrency helps:

- **I/O-bound work** spends most of its time waiting: for a network response, a disk read, a database query, a lock. While one task waits, another can use the CPU. Concurrency helps **even on a single core**, because the waiting time of one task is filled with useful work from another.
- **CPU-bound work** is always computing (hashing, image processing, compression). There is no waiting to fill. Concurrency on one core only adds switching overhead. To go faster you need **parallelism**: more cores actually computing at the same time.

Keep this distinction in mind. It explains almost every trade-off later in this course: why Node is excellent for I/O-heavy APIs, why CPU-heavy work hurts it, and why Go's scheduler behaves differently for network calls and file reads.

### Why Go talks about concurrency so much

Go gives you goroutines and channels as first-class building blocks, so concurrent structure is cheap to write. Whether that structure becomes parallel execution is up to the runtime scheduler and the number of cores available. Node.js gives you an event loop and promises/async-await, a different concurrent structure that, by default, runs on one thread. The rest of this course is about how each runtime turns concurrent structure into execution.

## 2. OS threads vs goroutines: why Go uses an M:N scheduler

To understand the Go scheduler, start with what the operating system provides.

### What an OS thread costs

A thread is the unit the OS kernel schedules onto CPU cores. Threads are powerful, but they are not free:

- **Stack memory.** OS threads typically reserve a large fixed stack (commonly in the 1 MB to 8 MB range, depending on the OS and settings). Creating tens of thousands of threads means reserving a lot of virtual memory for stacks.
- **Context-switch cost.** Switching between threads is done by the kernel. It has to save and restore registers, switch scheduling state, and it often disturbs CPU caches and the TLB, because the next thread touches different memory. Kennedy's Part I describes this overhead and the rule of thumb "less is more": too many runnable threads means more time spent switching and less time doing useful work.
- **Scheduling is general purpose.** The kernel scheduler does not know which threads are running Go code, which are blocked in a syscall, or which goroutine would benefit from cache locality.

### What a goroutine costs

A goroutine is a user-space unit of execution managed by the Go runtime, not by the kernel. A new goroutine starts with a small stack of **2 KB**, and the stack **grows and shrinks** automatically as the goroutine calls deeper functions.

You can measure the starting cost yourself:

~~~go
package main

import (
	"fmt"
	"runtime"
	"sync"
)

func stackInUse() uint64 {
	runtime.GC()
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return m.StackInuse
}

func main() {
	const n = 100_000
	before := stackInUse()

	release := make(chan struct{})
	var started sync.WaitGroup
	started.Add(n)
	for i := 0; i < n; i++ {
		go func() {
			started.Done()
			<-release // block until released
		}()
	}
	started.Wait()

	after := stackInUse()
	fmt.Printf("%d goroutines use %.1f MB of stack, about %.1f KB each\\n",
		n, float64(after-before)/1e6, float64(after-before)/float64(n)/1024)
	close(release)
}
~~~

On a 64-bit Linux machine this prints roughly 2 KB per goroutine. One hundred thousand blocked goroutines use about 200 MB of stack. The same number of OS threads with megabyte stacks would reserve orders of magnitude more memory.

Goroutines are cheap, but not free. Each live goroutine keeps its stack and anything reachable from it. See *Safe concurrency in Go* for leaks and lifetime management.

### Three ways to map user tasks to threads

| Model | Mapping | Consequence |
|---|---|---|
| **1:1** | Each user-level thread is one OS thread | Simple, but expensive at high counts; kernel does all scheduling |
| **N:1** | Many user tasks on one OS thread | Cheap switching, but no parallelism, and one blocking syscall blocks everything |
| **M:N** | M goroutines multiplexed onto N OS threads | Cheap creation and switching, plus parallelism across cores |

Note: the **M** in "M:N" is unrelated to the **M** in GMP. In M:N, M is just a variable for the number of user-level tasks (goroutines in Go), and N is the number of OS threads. In GMP, **M** is the OS thread itself, and the goroutines are **G**.

Go uses **M:N**. The runtime creates goroutines freely, and runs them on a smaller, dynamic set of OS threads. Switching between goroutines happens in user space, without entering the kernel, and is much cheaper than a kernel thread switch. And because several OS threads run Go code at once, goroutines can run in parallel.

The hard part of M:N is deciding **which goroutine runs on which thread, when**, without a central bottleneck. That is what the GMP model solves.

## 3. The GMP scheduler in depth

### Why P was invented

Before Go 1.1, the scheduler had a single global mutex protecting all scheduling state, and threads frequently handed goroutines to each other. Dmitry Vyukov's *Scalable Go Scheduler Design Doc* (2012) lists the problems: a single global lock, goroutine hand-off between threads, per-thread memory caches attached to every thread (including threads blocked in syscalls), and aggressive blocking and unblocking of threads. His example: a server that could not use more than about 70% of an 8-core machine, with much of the lost time spent waiting on the runtime's locks.

The fix, shipped in Go 1.1, was to introduce a third entity: **P**, the *processor*.

### G, M and P

- **G (goroutine):** the work. It holds the goroutine's stack, program counter and scheduling state (runnable, running, waiting).
- **M (machine):** an OS thread. It is created and scheduled by the kernel. An M must have a P attached to execute Go code.
- **P (processor):** a logical scheduling context and a **resource required to run Go code**. It owns a **local run queue** of runnable goroutines, plus caches such as the memory allocator cache. **The number of Ps equals GOMAXPROCS.**

The key insight: resources needed to run Go code (the local queue, allocator caches) belong to **P**, not to **M**. When an M blocks in a syscall, it can hand its P to another M, and the P's queued goroutines keep running. The number of threads blocked in syscalls can grow, but the number of threads executing Go code at once stays bounded by GOMAXPROCS.

~~~text
                 Global run queue (GRQ): [ G7 | G8 ]
                          ^        |
        overflow / fairness|        | pulled in batches
                          |        v
   +------------------------+   +------------------------+
   | P0                     |   | P1                     |
   | runnext: G3            |   | runnext: -             |
   | local run queue: G1 G2 |   | local run queue: G4 G5 |
   +-----------+------------+   +-----------+------------+
               | attached                   | attached
   +-----------v------------+   +-----------v------------+
   | M0 (OS thread)         |   | M1 (OS thread)         |
   | running G0             |   | running G6             |
   +-----------+------------+   +-----------+------------+
               |                            |
            CPU core                     CPU core

   M2 (OS thread) blocked in a file read, running G9, holds NO P
   Netpoller (epoll/kqueue): G10, G11 parked waiting for sockets
   sysmon: background runtime thread, runs without a P
~~~

### Run queues: local, runnext, and global

Each P has:

- A **local run queue (LRQ)**: a fixed-size ring buffer of runnable goroutines.
- A **runnext** slot: a single goroutine that the current goroutine just made runnable (for example, the receiver that a channel send just woke up). It runs next, which helps cache locality. If runnext is occupied, the previous occupant is pushed to the local queue.
- If a P's local queue is full, half of it is moved to the **global run queue (GRQ)**.

The GRQ is also where goroutines go when they become runnable without a current P, for example when a goroutine is readied from a thread that is not running Go code.

### How a P picks the next goroutine

The runtime function findRunnable in runtime/proc.go decides what runs next. Simplified, and in order:

1. **Periodically (once every 61 scheduling turns)**, check the **global run queue** first. This guarantees fairness: without it, goroutines on local queues that keep waking each other could starve goroutines sitting in the global queue.
2. Check the **local run queue** (including runnext).
3. Check the **global run queue**, and take a batch (about half a local queue) into the local queue.
4. Do a **non-blocking poll of the netpoller** for goroutines whose network I/O is ready.
5. **Steal work** from other Ps.
6. If nothing is found, release the P and eventually sleep, possibly blocking in the netpoller until I/O or a timer wakes it.

### Work stealing

When a P runs out of local work, its M becomes a **spinning** M and tries to **steal** goroutines from other Ps. It picks victims in a pseudo-random order and takes roughly **half** of the victim's local run queue. If the first attempts fail, it tries again, and as a last resort it may also take timers or the victim's runnext goroutine.

Stealing keeps cores busy when work is unevenly distributed, and it avoids a central lock because each P mostly touches its own queue. To avoid wasting CPU, the runtime limits the number of spinning Ms to about half of the busy Ps.

### Network I/O: the netpoller

Network sockets can be waited on asynchronously using OS facilities: **epoll** on Linux, **kqueue** on macOS and BSD, **IOCP** on Windows. Go integrates this into the runtime as the **netpoller**:

1. A goroutine calls Read on a TCP connection and no data is available yet.
2. The runtime registers the socket with the poller and **parks the goroutine** (state waiting). The M is **not** blocked; it immediately runs another goroutine from its P.
3. When the socket becomes readable, the poller marks the goroutine runnable and puts it back on a run queue.

This is why a Go server can have hundreds of thousands of idle connections: each waiting connection is just a parked goroutine with a small stack, not a blocked thread. The poller is checked by scheduler threads looking for work, by a thread that goes idle and sleeps in the poller, and by **sysmon**, which polls if nobody has polled for more than 10 ms.

Note that Kennedy's 2018 article describes the netpoller as having its own OS thread and event loop. Treat that as a simplification: in current Go the polling is integrated into the scheduler and sysmon.

### Blocking syscalls: handing off the P

Some operations cannot use the netpoller. On Unix, ordinary **file I/O** is blocking, and so are **cgo calls** into C code. When a goroutine enters a blocking syscall:

1. The goroutine and its M go into the kernel and block together.
2. The P is **detached** from that M. If the P has runnable goroutines (or other work), the runtime hands it to another M, reusing an idle thread or creating a new one.
3. If the syscall is short, the handoff may not happen immediately. **sysmon** checks for Ps stuck in syscalls and retakes them.
4. When the syscall returns, the goroutine tries to get a P back: its old P if it is idle, or any idle P. If none is available, the goroutine is put on the global run queue and the M goes to sleep.

So a blocking syscall can temporarily increase the number of OS threads, but it does not stop other goroutines from running. There is **no limit** on the number of threads blocked in syscalls; GOMAXPROCS only limits threads executing Go code simultaneously. There is only a high safety cap on the total number of threads, which crashes the program if exceeded, to protect against runaway thread creation. The default cap is **10,000 threads**, and runtime/debug.SetMaxThreads changes it. If the program tries to use more threads than the cap, it dies with a fatal error ("thread exhaustion"), which recover cannot catch.

Normally the scheduler does not keep a goroutine on one OS thread, but **runtime.LockOSThread** wires the calling goroutine to its current M until it calls runtime.UnlockOSThread; you use it when cgo libraries or OS calls, including thread-specific syscalls, depend on thread-local state or must run on the same thread.

### sysmon: the background monitor

**sysmon** is a runtime thread that runs **without a P**. It wakes up periodically and does housekeeping:

- **Retakes Ps** from Ms that have been blocked in syscalls.
- **Preempts goroutines** that have been running too long (see chapter 4). The time slice is **10 ms**.
- **Polls the netpoller** if it has not been polled for more than 10 ms.
- Since Go 1.25, periodically updates GOMAXPROCS when CPU availability changes (see chapter 5).
- Prints scheduler traces when GODEBUG=schedtrace is set.

### schedtrace: watching the scheduler

~~~bash
GODEBUG=schedtrace=100 ./myprogram
~~~

Each line looks like this:

~~~text
SCHED 104ms: gomaxprocs=2 idleprocs=0 threads=4 spinningthreads=0 needspinning=1 idlethreads=1 runqueue=3 [ 0 3 ]
~~~

- gomaxprocs: number of Ps.
- idleprocs: Ps with no work.
- threads: total Ms.
- runqueue: goroutines in the global run queue.
- The bracketed numbers: goroutines in each P's local run queue.

Adding scheddetail=1 prints one line per P, M and G. This is a useful way to *see* work stealing and syscall threads during the exercise.

## 4. Preemption: cooperative before Go 1.14, asynchronous after

Scheduling only works if running goroutines eventually give up the CPU. How Go forces that has changed over time.

### Cooperative scheduling and safe points

The Go scheduler runs in user space. Historically, a goroutine was switched out only at **safe points**, mainly **function calls**. The compiler inserts a small check in the function prologue; if the goroutine has been asked to stop, it calls into the scheduler. Other natural switch points are channel operations, mutex waits, syscalls and the go statement.

This worked well for most code, because most code calls functions frequently. But it had a famous hole: **a tight loop without function calls**.

~~~go
for {
	sink++ // no function call, no safe point
}
~~~

Before Go 1.14, such a loop could run forever without being preempted. With GOMAXPROCS=1, it could starve every other goroutine. It could also delay **garbage collection**, because the GC needs to stop all goroutines at safe points, and stop-the-world pauses would hang waiting for the loop. Kennedy's Part II (written for Go 1.11) describes exactly this, and mentions the proposal to add non-cooperative preemption.

### Asynchronous preemption in Go 1.14

**Go 1.14 (2020)** made goroutines **asynchronously preemptible**. The Go 1.14 release notes say: "Goroutines are now asynchronously preemptible. As a result, loops without function calls no longer potentially deadlock the scheduler or significantly delay garbage collection."

How it works, in outline:

1. sysmon notices that a goroutine has been running on a P for more than about **10 ms**.
2. It asks the runtime to preempt that goroutine. The runtime sends a **signal** to the thread running it. On Unix and Linux this signal is **SIGURG**, which is why running strace on a Go program shows SIGURG signals.
3. The signal handler checks whether the goroutine is at a point where it can be safely stopped (for example, the GC must be able to find all pointers). If so, it redirects the goroutine into the scheduler, which puts it back on a run queue and runs something else.

You can turn asynchronous preemption off for debugging with GODEBUG=asyncpreemptoff=1, which restores the old behavior.

### Demonstration

~~~go
package main

import (
	"fmt"
	"os"
	"runtime"
	"time"
)

var sink int

func main() {
	go func() {
		for {
			sink++ // tight loop with no function calls
		}
	}()

	time.Sleep(50 * time.Millisecond) // let the loop start on the only P

	done := make(chan struct{})
	go func() { close(done) }()

	select {
	case <-done:
		fmt.Println("second goroutine ran")
	case <-time.After(3 * time.Second):
		fmt.Println("second goroutine did NOT run within 3s")
		os.Exit(0)
	}
	_ = runtime.GOMAXPROCS(0)
}
~~~

Run it with GOMAXPROCS=1:

~~~bash
go build -o preempt .
GOMAXPROCS=1 ./preempt                                  # second goroutine ran
GOMAXPROCS=1 GODEBUG=asyncpreemptoff=1 timeout 5 ./preempt   # hangs until timeout
~~~

With asynchronous preemption disabled, the tight loop never reaches a safe point, and on a single P nothing else runs, not even the timer for the 3 second timeout. With default settings, sysmon preempts the loop after about 10 ms and the second goroutine runs.

### What this means in practice

- On modern Go you do not need to sprinkle runtime.Gosched() in loops to be a good citizen. Preemption is handled by the runtime.
- Preemption is about **fairness**, not parallelism. A CPU-bound goroutine can be paused so others get a turn, but on one core they still share that one core.
- Preemption does not make shared data safe. A goroutine can still be interrupted between a read and a write of shared state. You still need mutexes, atomics or channels (see *Safe concurrency in Go*).
- A goroutine blocked in a **syscall or cgo call** cannot be preempted by a signal in the same way; instead sysmon retakes its P, as described in chapter 3.

## 5. GOMAXPROCS: defaults, containers and tuning

### What GOMAXPROCS means

The runtime documentation says: "The GOMAXPROCS variable limits the number of operating system threads that can execute user-level Go code simultaneously. There is no limit to the number of threads that can be blocked in system calls on behalf of Go code; those do not count against the GOMAXPROCS limit."

In GMP terms, **GOMAXPROCS is the number of Ps**, and therefore the maximum number of goroutines executing Go code **in parallel**. You can read it with runtime.GOMAXPROCS(0) and change it with runtime.GOMAXPROCS(n) or the environment variable.

### Defaults over time

- **Go 1.5 through Go 1.24:** GOMAXPROCS defaulted to runtime.NumCPU(), the number of logical CPUs visible to the process. Before Go 1.5 the default was 1.
- **Go 1.25:** container-aware defaults on Linux.

### The container problem

Inside a container, runtime.NumCPU() returns the number of logical CPUs **on the host** (unless CPU affinity restricts it), not the container's CPU limit. Imagine a Go service with a Kubernetes CPU **limit of 2** running on a node with **64 cores**. Before Go 1.25, GOMAXPROCS would be 64. The Go runtime, including garbage collection, could run dozens of threads at once, quickly burn through the container's CPU quota, and the kernel would **throttle** the container: it pauses the container's threads until the next quota period (typically 100 ms). Throttling causes latency spikes, especially in tail latency.

Many teams fixed this with Uber's library go.uber.org/automaxprocs, which reads the cgroup CPU quota and sets GOMAXPROCS accordingly.

### What Go 1.25 changed

From the Go 1.25 release notes and the Go blog post *Container-aware GOMAXPROCS*:

1. **On Linux**, the runtime considers the **cgroup CPU bandwidth limit** of the process. If the limit is lower than the number of logical CPUs, GOMAXPROCS defaults to the lower value. In Kubernetes this corresponds to the **CPU limit**, not the CPU request.
2. **On all OSes**, the runtime **periodically updates** GOMAXPROCS if the available logical CPUs or the cgroup CPU limit change (sysmon checks at most once per second).

Details worth knowing for follow-ups:

- A fractional limit such as **2.5** CPUs is **rounded up**, to 3.
- The default is **never below 2**, unless the logical CPU count or affinity mask is below 2.
- **CPU requests are not considered.** A container with a request but no limit can burst into idle CPU, so limiting GOMAXPROCS to the request would waste that capacity.
- Both behaviors are disabled if GOMAXPROCS is set manually (environment variable or runtime.GOMAXPROCS). They can also be disabled with GODEBUG=containermaxprocs=0 and GODEBUG=updatemaxprocs=0.
- The new defaults depend on the **language version in go.mod**. If go.mod says go 1.24 or lower, the old defaults apply even when building with a newer toolchain. runtime.SetDefaultGOMAXPROCS (new in 1.25) restores the default behavior.
- GOMAXPROCS is a **parallelism** limit (how many goroutines run at once). A CPU limit is a **throughput** limit (how much CPU time per period). They are close but not identical; very spiky workloads can behave slightly differently.

### How would you set GOMAXPROCS in Kubernetes?

A good answer:

1. Know your Go version and go.mod language version. On **Go 1.25+** with go 1.25 or later in go.mod, and a CPU **limit** set, the default is already sensible. Do not set GOMAXPROCS manually unless you have a reason, because setting it disables automatic updates.
2. On **older Go**, use automaxprocs or set GOMAXPROCS explicitly to match the CPU limit.
3. If the container has **no CPU limit**, Go sees the node's CPUs. If that causes problems (noisy neighbors, throttling at the node level), consider setting a limit or GOMAXPROCS explicitly, weighing utilization against predictable latency.
4. Verify with runtime.GOMAXPROCS(0) logged at startup, and watch CPU throttling metrics (for example container_cpu_cfs_throttled_periods_total).

### When to tune GOMAXPROCS

Rarely. Reasons to change it:

- Running on old Go in containers with CPU limits (lower it).
- Running alongside other CPU-heavy processes in the same container and wanting to leave CPU for them.
- Benchmarking to see how a workload scales with parallelism.

Setting GOMAXPROCS=1 is also a useful debugging tool: it removes parallelism, which can make some timing-dependent bugs more or less likely, but it does **not** make code race-free. Goroutines are still interleaved concurrently.

## 6. Node's concurrency model: one JavaScript thread and the event loop

Node.js takes a different approach to concurrency. Instead of many lightweight threads of execution, it uses **one main thread** running JavaScript, and an **event loop** that reacts to completed asynchronous operations.

### What "single-threaded" really means

The Node.js event loop guide says the event loop "allows Node.js to perform non-blocking I/O operations, despite the fact that a single JavaScript thread is used by default, by offloading operations to the system kernel whenever possible."

Be precise in interviews: **your JavaScript runs on a single thread**, one piece of JavaScript at a time, and each callback runs to completion before the next one starts (run-to-completion). But the **Node process has several threads**: the libuv thread pool, threads used internally by the runtime and garbage collector, and any worker threads you create. So "Node is single-threaded" is shorthand for "JavaScript on the main thread is single-threaded".

Because JavaScript runs one callback at a time, two callbacks never modify the same variable at the same instant. That removes a whole class of data races. The price: **if one callback runs for a long time, nothing else runs**.

That does **not** mean Node has no race conditions. At every await, the current function pauses and other requests can run. This gives you the same **check-then-act** logical race as in *Safe concurrency in Go*:

~~~js
let storedBalance = 100; // simulated database row
const db = {
  async read() {
    await new Promise(resolve => setTimeout(resolve, 10));
    return storedBalance;
  },
  async save(balance) {
    await new Promise(resolve => setTimeout(resolve, 10));
    storedBalance = balance;
  },
};

async function withdraw(amount) {
  const balance = await db.read();
  if (balance < amount) return console.log('insufficient funds');
  await db.save(balance - amount); // another request can run during this await
  console.log('withdrawn', amount);
}

await Promise.all([withdraw(80), withdraw(80)]);
console.log('balance:', storedBalance);
// withdrawn 80
// withdrawn 80
// balance: 20
~~~

Both requests read a balance of 100 before either one saves. Both see enough money and both withdraw 80, but the final balance is 20: one withdrawal overwrote the other. No two callbacks wrote to the same variable at the same instant, so there was no data race. The fix is to make the check and the update one atomic operation, for example a single conditional SQL update (UPDATE accounts SET balance = balance - 80 WHERE id = ... AND balance >= 80) or a transaction with row locking. Serializing operations per account in one process also works, but only if that process is the only one handling the account.

### libuv and the event loop phases

The event loop is implemented by **libuv**, a C library. Each loop iteration goes through phases. The current Node guide shows this simplified overview of the event loop's order of operations:

~~~text
   ┌───────────────────────────┐
   │           timers          │
   └─────────────┬─────────────┘
                 │
                 v
   ┌───────────────────────────┐
┌─>│     pending callbacks     │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐
│  │       idle, prepare       │
│  └─────────────┬─────────────┘      ┌───────────────┐
│  ┌─────────────┴─────────────┐      │   incoming:   │
│  │           poll            │<─────┤  connections, │
│  └─────────────┬─────────────┘      │   data, etc.  │
│  ┌─────────────┴─────────────┐      └───────────────┘
│  │           check           │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐
│  │      close callbacks      │
│  └─────────────┬─────────────┘
│  ┌─────────────┴─────────────┐
└──┤           timers          │
   └───────────────────────────┘
~~~

The first **timers** box runs only before the loop starts; each iteration then goes from pending callbacks through poll, check and close callbacks to timers, and returns to pending callbacks. Since libuv 1.45 (Node 20), timers run after poll in each iteration, and libuv still runs timers once before the loop starts.

The phases you should be able to explain:

- **Pending callbacks:** executes some system operation callbacks deferred from the previous iteration, such as certain TCP errors.
- **Poll:** retrieves new I/O events and runs their callbacks (incoming connections, data on sockets, completed file reads). If there is nothing to do, the loop can **block here** waiting for events, but only up to the time until the next timer is due.
- **Check:** runs callbacks scheduled with setImmediate, right after the poll phase.
- **Close callbacks:** runs close events, for example when a socket is destroyed abruptly.
- **Timers:** runs callbacks whose setTimeout/setInterval threshold has passed. A timer's delay is a *minimum*, not a guarantee; other callbacks can delay it.

Each phase has a FIFO queue, and the loop runs callbacks in that queue until it is empty or a system-dependent limit is reached, then moves on.

### Microtasks: process.nextTick and promises

process.nextTick and promise callbacks are **not** phases. They run **between** callbacks, after the current operation finishes and before the event loop continues. Node has two queues here:

- The **next tick queue** (process.nextTick).
- The **microtask queue** (promise reactions such as .then, and queueMicrotask).

The process docs state: "every time the 'next tick queue' is drained, the microtask queue is drained immediately after." So in **CommonJS** modules, process.nextTick callbacks run before promise callbacks. In **ES modules**, the module itself is evaluated inside the microtask queue, so promise callbacks scheduled at the top level run before process.nextTick callbacks. This was verified on Node 24:

~~~js
// order.cjs (CommonJS)
setTimeout(() => console.log('setTimeout 0'), 0);
setImmediate(() => console.log('setImmediate'));
process.nextTick(() => console.log('nextTick'));
Promise.resolve().then(() => console.log('promise'));
console.log('sync');
// sync -> nextTick -> promise -> setTimeout 0 / setImmediate (order of these two varies)
~~~

~~~js
// order.mjs (ES module), same scheduling calls
// promise -> nextTick -> timers/immediate
~~~

**Node 11 changed when these queues run during timers.** Before Node 11, Node ran the whole list of ready timers (or immediates) and only then drained process.nextTick and promise microtasks. Since **Node 11**, those queues are drained after **each** setTimeout and setImmediate callback, which is closer to how browsers behave.

~~~js
for (const n of [1, 2]) {
  setTimeout(() => {
    console.log('t' + n);
    Promise.resolve().then(() => console.log('p' + n));
  }, 0);
}
// before Node 11: t1, t2, p1, p2
// Node 11 and later: t1, p1, t2, p2
~~~

The output assumes both timers expire in the same pass through the timers phase. The same change applies to setImmediate.

**Starvation risk:** both queues are drained completely, including callbacks added while draining. A recursive process.nextTick (or a recursive promise chain) can prevent the loop from ever reaching the poll phase, starving I/O. In a quick test on Node 24, two million recursive nextTick calls delayed a 10 ms timer until they finished, and a recursive promise chain running for 500 ms delayed a 10 ms timer by about 500 ms.

### setImmediate vs setTimeout(0) vs process.nextTick

- **process.nextTick(fn):** runs as soon as the current operation completes, before promises (in CommonJS) and before the event loop continues to any phase.
- **setImmediate(fn):** runs in the **check** phase, after poll.
- **setTimeout(fn, 0):** runs in the **timers** phase. The minimum delay is clamped to 1 ms.

When both setTimeout(fn, 0) and setImmediate are scheduled from the **main module**, their order is **non-deterministic**, because it depends on how long process startup takes relative to the timer threshold. When both are scheduled **inside an I/O callback**, **setImmediate always runs first**, because the loop moves from poll to check before cycling back to timers.

### The libuv thread pool

Some operations cannot be done asynchronously by the OS in a portable way, or are CPU-heavy. libuv runs them on a **thread pool**:

- **File system:** all fs APIs except FSWatcher and the explicitly synchronous ones.
- **DNS:** dns.lookup() and dns.lookupService() (which call the system's getaddrinfo). Note that dns.resolve*() uses the network DNS resolver (c-ares) and does **not** use the thread pool.
- **Crypto:** pbkdf2, scrypt, randomBytes, randomFill, generateKeyPair (the asynchronous versions).
- **Zlib:** all asynchronous zlib APIs.
- User code submitted through C++ addons via uv_queue_work().

The default pool size is **4** threads. You can change it with the **UV_THREADPOOL_SIZE** environment variable at startup. When all four threads are busy, further pool tasks wait in a queue. For example, four slow pbkdf2 or fs calls delay DNS resolution for outgoing HTTP requests: http.get with a hostname resolves it with dns.lookup by default, and Node's built-in fetch (based on undici) also uses dns.lookup by default for a new connection unless a custom lookup or dispatcher changes that. You can raise UV_THREADPOOL_SIZE before starting the process, up to libuv's maximum of **1024**, or move CPU-heavy work to worker threads; requests that reuse an existing connection do not need a new lookup.

When a pool task finishes, the worker notifies the loop, and the JavaScript callback runs later on the main thread.

### What is NOT in the thread pool

**Network I/O does not use the thread pool.** Sockets are non-blocking and are polled with the OS mechanism: **epoll** on Linux, **kqueue** on macOS, **IOCP** on Windows. The libuv design overview says it explicitly: "libuv uses a thread pool to make asynchronous file I/O operations possible, but network I/O is always performed in a single thread, each loop's thread."

This matters because it explains Node's strength: thousands of network connections are handled by the kernel's readiness notifications and one loop thread, without a thread per connection.

### Why blocking the event loop is so bad

The guide *Don't Block the Event Loop* explains that Node handles many clients with few threads, so fairness is the application's responsibility. If a callback runs a long synchronous computation, every other client waits. Examples: parsing a huge JSON payload, a catastrophic regular expression (ReDoS), synchronous fs calls such as fs.readFileSync in a request handler, or crypto.pbkdf2Sync.

~~~js
import http from 'node:http';

http.createServer((req, res) => {
  if (req.url === '/hash') {
    const end = Date.now() + 2000;
    while (Date.now() < end) {} // 2 seconds of CPU work on the main thread
    res.end('hashed');
    return;
  }
  res.end('ok'); // /health waits behind /hash
}).listen(3000);
~~~

If one client calls /hash, a /health request arriving right after waits about 2 seconds, even though it does almost no work. In a NestJS app, this applies to controllers, guards, pipes, interceptors and BullMQ processors that run in the same process.

Note that await does not move CPU work off the thread. await only yields when the awaited operation is asynchronous. await Promise.resolve(heavySyncWork()) still runs heavySyncWork() on the main thread first.

## 7. Parallelism in Node: worker threads, cluster, child processes and queues

Node gives you concurrency on one thread. To get **parallelism** for JavaScript CPU work, you need more than one JavaScript thread or process.

### worker_threads

The worker_threads module "enables the use of threads that execute JavaScript in parallel." Each worker has its **own V8 isolate, event loop and memory**. Workers are "useful for performing CPU-intensive JavaScript operations. They do not help much with I/O-intensive work", because Node's built-in async I/O is already efficient.

Workers communicate by message passing (postMessage). Unlike processes, they can **share memory** through SharedArrayBuffer, or transfer ownership of an ArrayBuffer.

~~~js
// main.mjs
import { Worker } from 'node:worker_threads';

function hashInWorker(password) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./hash-worker.mjs', import.meta.url), {
      workerData: password,
    });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error('worker stopped with exit code ' + code));
    });
  });
}

console.time('worker');
const pending = hashInWorker('secret');
const tick = setInterval(() => console.log('main thread still responsive'), 100);
console.log((await pending).slice(0, 16));
clearInterval(tick);
console.timeEnd('worker');
~~~

~~~js
// hash-worker.mjs
import { parentPort, workerData } from 'node:worker_threads';
import { pbkdf2Sync } from 'node:crypto';

const hash = pbkdf2Sync(workerData, 'salt', 600_000, 64, 'sha512');
parentPort.postMessage(hash.toString('hex'));
~~~

The docs warn that creating a worker per task is expensive; in practice you use a **pool of workers**. Messages are copied with the structured clone algorithm unless transferred, so passing large objects has a cost.

### Limiting a worker's memory and time

A worker also lets you contain a task that misbehaves. Pass **resourceLimits** to the Worker constructor, for example { maxOldGenerationSizeMb: 512 }, to cap the worker's JavaScript heap; reaching the limit terminates that worker with an error. These limits apply only to the JavaScript engine, not to ArrayBuffers or other external data. For time, start a timer (or use an AbortSignal from AbortSignal.timeout) and call **worker.terminate()** when it expires. terminate() stops the worker's JavaScript and returns a promise that resolves with the exit code once the worker has exited.

**Connection to EDGE:** in the PDF text extractor I wrote at EDGE, each call creates a worker with a heap limit through resourceLimits.maxOldGenerationSizeMb. The document-processing use case passes AbortSignal.timeout(...), and when that signal aborts the adapter calls worker.terminate(); it also terminates the worker in finally, so no thread is left behind. A BullMQ processor calls that use case, which then calls the extractor.

### cluster

The cluster module runs **multiple Node processes** that share a server port. By default (on all platforms except Windows) the primary process accepts connections and distributes them to workers **round-robin**. Each worker is a separate process with its own memory and event loop, so one blocked worker does not block the others, and a crash in one worker does not kill the others.

Trade-offs: processes use more memory than threads, and they do not share in-memory state (caches, sessions), so shared state must live in Redis or a database. In containers, it is also common to run one Node process per container and scale with replicas instead of cluster.

### child_process

child_process.fork, spawn and exec run separate processes, useful for running external programs or isolating heavy jobs. Communication is through IPC or stdio. The *Don't Block the Event Loop* guide warns against creating a child process per client, because requests can arrive faster than processes can be created.

### Choosing a pool size

The same guide notes that a CPU-intensive task only progresses while its thread is scheduled on a core. If you have 4 logical cores and 5 CPU-bound workers, one cannot make progress, and you pay overhead for nothing. For CPU work, size the pool around the available cores; os.availableParallelism() gives an estimate of the available parallelism.

### Offloading with BullMQ

Another option is to move heavy work **out of the request path** entirely:

1. The HTTP handler adds a job to a BullMQ queue in Redis and returns quickly (for example 202 Accepted with a job id).
2. A **worker** picks up the job and does the heavy work.
3. The client polls for the result or receives it through SSE or WebSocket.

The important nuance: **BullMQ does not automatically move CPU work off the event loop.** A BullMQ processor is JavaScript that runs in the worker process. If the worker runs in the same process as the HTTP server, a CPU-heavy job still blocks that event loop. To really isolate CPU work you can:

- Run BullMQ workers in a **separate process** (or separate deployment), so blocking the worker does not block HTTP requests.
- Use BullMQ **sandboxed processors**, which run the processor in a separate process or worker thread.
- Do the CPU work inside a **worker thread** from the processor.
- Move the heavy work to a service written in a language with cheap parallelism, such as **Go**.

Queues also give you retries, persistence and rate limiting, which worker threads alone do not.

## 8. Side by side: the same workloads in Go and Node

### Workload A: 10,000 concurrent HTTP calls to a slow external API

This is **I/O-bound** work: almost all the time is spent waiting for the network.

**In Go:**

~~~go
package main

import (
	"fmt"
	"io"
	"net/http"
	"sync"
	"sync/atomic"
	"time"
)

func main() {
	client := &http.Client{
		Timeout: 10 * time.Second,
		Transport: &http.Transport{
			// Default is 2 idle connections per host. Keep 200 so the
			// 200 concurrent calls to this host can reuse their connections.
			MaxIdleConnsPerHost: 200,
		},
	}
	sem := make(chan struct{}, 200) // bound concurrency to 200 in-flight calls
	var wg sync.WaitGroup
	var ok atomic.Int64

	for i := 0; i < 10_000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()

			resp, err := client.Get("http://localhost:8080/slow")
			if err != nil {
				return
			}
			io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			ok.Add(1)
		}()
	}
	wg.Wait()
	fmt.Println("completed:", ok.Load())
}
~~~

What happens: each call runs in its own goroutine and *looks* blocking, but when the goroutine waits for the response, the netpoller parks it and the thread runs other goroutines. The 200 limit protects the downstream service and local resources (sockets, file descriptors). Up to GOMAXPROCS goroutines run Go code in parallel, but since they mostly wait, a few threads handle all 10,000 calls.

The semaphore here is acquired **inside** the goroutine, so it limits **in-flight calls, not goroutines**: all 10,000 goroutines are created, and most of them park on sem <- struct{}{}. To limit both, acquire the slot **before** the go statement and release it inside the goroutine when the call finishes. Then the loop itself waits whenever 200 slots are taken. This is the same bounded fan-out as errgroup.SetLimit in *Safe concurrency in Go*, where g.Go blocks until a slot is free.

Connection reuse matters here too. A client without a custom Transport uses http.DefaultTransport, which keeps only **2 idle connections per host** (DefaultMaxIdleConnsPerHost = 2). With 200 parallel HTTP/1.1 calls to the same host, most connections would be closed after use instead of reused, forcing new connections for later calls. The side that closes a TCP connection first may keep its local port in TIME_WAIT for a while, so enough churn can exhaust ephemeral ports. Setting MaxIdleConnsPerHost to 200 matches the concurrency limit. For a real service, an alternative is to clone http.DefaultTransport and change that one field, which keeps its other settings, such as the proxy from the environment and the 90 second idle timeout; the newly created Transport above does not include those settings.

**In Node:**

~~~js
const limit = 200;
let active = 0;
const queue = [];

function acquire() {
  if (active < limit) {
    active++;
    return Promise.resolve();
  }
  return new Promise((resolve) => queue.push(resolve));
}

function release() {
  const next = queue.shift();
  if (next) next();
  else active--;
}

async function callSlow() {
  await acquire();
  try {
    const res = await fetch('http://localhost:8080/slow');
    await res.arrayBuffer();
    return res.ok;
  } finally {
    release();
  }
}

const results = await Promise.all(Array.from({ length: 10_000 }, callSlow));
console.log('completed:', results.filter(Boolean).length);
~~~

What happens: each fetch starts a non-blocking network request and returns a promise. The single thread registers the sockets with epoll/kqueue and moves on. When responses arrive, the callbacks resolve the promises. Concurrency comes from having many requests **in flight**, not from multiple threads. The small semaphore keeps at most 200 requests active.

**Comparison:** for I/O-bound workloads both models are efficient. Go uses goroutines that block in a synchronous style; Node uses callbacks and promises on one thread. Go can also use multiple cores to parse responses and run application code in parallel, which helps when each response requires non-trivial CPU work.

### Workload B: CPU-heavy hashing

Now the work is **CPU-bound**.

**In Node, on the main thread:**

~~~js
import { pbkdf2Sync } from 'node:crypto';

const start = performance.now();
for (let i = 0; i < 4; i++) {
  pbkdf2Sync('password', 'salt', 600_000, 64, 'sha512');
}
console.log('sync on main thread ms:', (performance.now() - start).toFixed(0));
~~~

All four hashes run one after another on the main thread, and during that time no HTTP request is processed.

**In Node, on the libuv thread pool:**

~~~js
import { pbkdf2 } from 'node:crypto';

const hash = () =>
  new Promise((resolve, reject) =>
    pbkdf2('password', 'salt', 600_000, 64, 'sha512', (err, key) =>
      err ? reject(err) : resolve(key)));

const start = performance.now();
await Promise.all([hash(), hash(), hash(), hash()]);
console.log('async on thread pool ms:', (performance.now() - start).toFixed(0));
~~~

The asynchronous pbkdf2 runs on the libuv thread pool, so the main thread stays responsive. With the default pool of 4, four hashes can run in parallel; with UV_THREADPOOL_SIZE=1 they run one at a time. On a test machine with 8 cores, four hashes took about 1.3 s synchronously, about 0.4 s asynchronously with the default pool, and about 1.3 s asynchronously with UV_THREADPOOL_SIZE=1. Your numbers will differ; the point is the shape.

But the thread pool is shared with file system and dns.lookup work. Heavy crypto on the pool can delay file reads, which is why *Don't Block the Event Loop* also warns about blocking the worker pool.

**In Go:**

~~~go
package main

import (
	"crypto/sha512"
	"fmt"
	"runtime"
	"sync"
	"time"

	"golang.org/x/crypto/pbkdf2"
)

func main() {
	fmt.Println("GOMAXPROCS =", runtime.GOMAXPROCS(0))
	var wg sync.WaitGroup
	start := time.Now()
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			pbkdf2.Key([]byte("password"), []byte("salt"), 600_000, 64, sha512.New)
		}()
	}
	wg.Wait()
	fmt.Println("8 hashes took", time.Since(start).Round(time.Millisecond))
}
~~~

Each hash runs in its own goroutine, and the scheduler spreads them across up to GOMAXPROCS cores. With GOMAXPROCS=1 they run one at a time (concurrently, not in parallel). With GOMAXPROCS=8 on an 8-core machine they run in parallel, close to 8 times faster if nothing else competes. Other goroutines, such as HTTP handlers, still get turns thanks to preemption.

**Note on the package:** this example uses golang.org/x/crypto/pbkdf2. Go 1.24 added **crypto/pbkdf2** to the standard library, and its Key function returns ([]byte, error). x/crypto/pbkdf2 still works: it wraps the standard library implementation and is frozen, meaning it is not accepting new features.

### Function coloring

Go and Node also differ in how asynchronous code spreads through a codebase. In Go, a blocking operation and a non-blocking one look the same to the caller: the function either returns or waits, and the runtime parks the goroutine while it waits. Starting concurrent work with go does not change the signature of the callers either. In Node, waiting for I/O without callbacks requires await, which makes the enclosing function async, and a caller that needs the result must itself await (or use .then). This spreads up the call chain, a problem known as **function coloring**: functions are split into synchronous and asynchronous kinds. The Node trade-off is that the code makes explicit where it can pause, which is also where other requests can interleave; Go's trade-off is simpler-looking code in which any call may silently block.

### Summary table

| Aspect | Go | Node.js |
|---|---|---|
| Unit of concurrency | Goroutine | Callback / promise on the event loop |
| JavaScript/Go code threads | Up to GOMAXPROCS run Go code in parallel | One main JavaScript thread |
| Extra threads | Dynamic Ms for blocking syscalls; runtime threads | libuv thread pool (default 4), runtime threads, worker_threads |
| Network I/O | Netpoller (epoll/kqueue/IOCP), goroutine parked | libuv poller (epoll/kqueue/IOCP), callback queued |
| File I/O | Blocking syscall; P handed off to another M | libuv thread pool |
| CPU parallelism | Built in: goroutines across Ps | worker_threads, cluster, child processes, or native async APIs on the pool |
| Risk of one slow task | Low for fairness (preemption), but it uses a P | High: blocks the whole event loop |
| Shared memory races | Possible; needs synchronization | Not between JS callbacks on the main thread; possible with SharedArrayBuffer in workers |

### Trade-offs to say out loud

- Node's model is simple to reason about for I/O: no locks in normal request handling, and great throughput for many connections.
- Node's weakness is CPU-bound work on the main thread, and the fixed thread pool for fs/DNS/crypto.
- Go's model gives you parallelism without changing how you write concurrent code, and blocking-style code that scales. The cost is that you must manage shared state safely.
- Architecture matters more than language: a Node API can stay responsive by moving CPU work to workers or queues, and a Go service can still be slow if it serializes work or overloads downstream systems.

## 9. How to answer Q11 in an interview

Aim for **60 to 90 seconds**, in three steps: define, explain Go, explain Node, then connect to your experience.

1. **Define the terms.** Concurrency is about structuring a program to deal with many things at once. Parallelism is about executing many things at the same time on multiple cores. Concurrency enables parallelism but does not guarantee it.
2. **Go.** Go supports both natively. Goroutines are lightweight concurrent units, and the runtime scheduler multiplexes them onto OS threads using the GMP model: G is a goroutine, M is an OS thread, P is a logical processor with a local run queue, and the number of Ps is GOMAXPROCS. Ps that run out of work steal from others. Network I/O parks the goroutine in the netpoller, and blocking syscalls detach the P so another thread can continue. Since Go 1.14 goroutines can be preempted asynchronously.
3. **Node.** Node runs JavaScript on a single main thread with an event loop provided by libuv. It handles many concurrent I/O operations by offloading them to the kernel (network) or to the libuv thread pool (file system, dns.lookup, crypto, zlib). It is concurrent but not parallel for JavaScript code. For CPU parallelism you use worker threads, cluster or child processes, or move the work to a queue or another service.
4. **Your experience.** Mention Go backend work at DIT/IFAL and the PDF extraction you wrote at EDGE: "At EDGE I implemented PDF text extraction in a worker thread, off the event loop, with time and memory limits, as part of a BullMQ job, so a CPU-heavy PDF wouldn't block the rest of the process." Mention that the heap limit used resourceLimits and that an AbortSignal timeout terminated the worker.

### Example spoken answer

> "Concurrency and parallelism are related but different. Concurrency is about dealing with many things at once, so it's about how you structure a program into independent tasks. Parallelism is about doing many things at the same time, physically, on multiple cores. A concurrent program can run on one core, switching between tasks, and it only becomes parallel when there are several cores and a runtime that uses them.
>
> Go gives you both. You write concurrent code with goroutines, and the runtime scheduler decides how they run. It uses the GMP model: G is a goroutine, M is an operating system thread, and P is a logical processor that holds a local queue of runnable goroutines. The number of Ps is GOMAXPROCS, which by default matches the available CPUs, and since Go 1.25 it also respects container CPU limits on Linux. Each P runs goroutines on its thread, and when a P runs out of work it steals goroutines from other Ps. When a goroutine waits on network I/O, the netpoller parks it and the thread runs something else, and when a goroutine blocks in a syscall, its P is handed to another thread. So thousands of goroutines can run concurrently and in parallel across cores.
>
> Node.js is different. Your JavaScript runs on a single main thread driven by the event loop from libuv. It gets concurrency by starting non-blocking I/O and running callbacks when the results are ready. Network I/O is handled by the operating system, and things like file system calls, dns.lookup and some crypto functions go to the libuv thread pool. But JavaScript itself doesn't run in parallel, so a heavy synchronous computation blocks every other request. To use multiple cores for CPU work in Node, you use worker threads or multiple processes with cluster, or you move the work out of the request path, for example to a BullMQ queue processed by a separate worker.
>
> I've worked with both: Go backend services at DIT/IFAL, and NestJS with BullMQ and Redis at EDGE, where I implemented PDF text extraction in a worker thread, off the event loop, with time and memory limits, as part of a BullMQ job, so a CPU-heavy PDF wouldn't block the rest of the process. So when I see CPU-heavy work in a Node service, my first question is whether it runs on the event loop, and if it does, where it should be moved."

### Common traps

- Saying "concurrency and parallelism are the same thing".
- Saying "Node is single-threaded" without mentioning the libuv thread pool and worker threads.
- Saying "Go runs one goroutine per OS thread".
- Saying "GOMAXPROCS is the number of threads". It is the number of Ps, the limit on threads running Go code at once; threads blocked in syscalls are extra.
- Saying "BullMQ moves CPU work off the event loop" without saying the worker must run separately.
- Confusing dns.lookup (thread pool) with dns.resolve (network resolver).
- Quoting old behavior: cooperative-only preemption (before Go 1.14) or GOMAXPROCS equal to host CPUs in containers (before Go 1.25).`,
  sources: [
  {
    "title": "Concurrency is not parallelism (talk slides)",
    "author": "Rob Pike",
    "url": "https://go.dev/talks/2012/waza.slide",
    "type": "talk"
  },
  {
    "title": "Scalable Go Scheduler Design Doc",
    "author": "Dmitry Vyukov",
    "url": "https://golang.org/s/go11sched",
    "type": "doc"
  },
  {
    "title": "Scheduling in Go series (Part I: OS Scheduler, Part II: Go Scheduler, Part III: Concurrency)",
    "author": "William Kennedy (Ardan Labs)",
    "url": "https://www.ardanlabs.com/blog/2018/08/scheduling-in-go-part2.html",
    "type": "article"
  },
  {
    "title": "Go 1.14 Release Notes (asynchronous preemption)",
    "author": "The Go Team",
    "url": "https://go.dev/doc/go1.14",
    "type": "doc"
  },
  {
    "title": "Container-aware GOMAXPROCS",
    "author": "Michael Pratt and Carlos Amedee (The Go Blog)",
    "url": "https://go.dev/blog/container-aware-gomaxprocs",
    "type": "article"
  },
  {
    "title": "Package runtime: GOMAXPROCS and GODEBUG schedtrace",
    "author": "The Go Team",
    "url": "https://pkg.go.dev/runtime",
    "type": "doc"
  },
  {
    "title": "The Node.js Event Loop, Timers, and process.nextTick()",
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
    "title": "libuv Design overview",
    "author": "libuv contributors",
    "url": "https://docs.libuv.org/en/v1.x/design.html",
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
    "title": "Package net/http: Transport and connection reuse",
    "author": "The Go Team",
    "url": "https://pkg.go.dev/net/http",
    "type": "doc"
  },
  {
    "title": "Package runtime/debug: SetMaxThreads",
    "author": "The Go Team",
    "url": "https://pkg.go.dev/runtime/debug",
    "type": "doc"
  },
  {
    "title": "Go 1.24 Release Notes",
    "author": "The Go Team",
    "url": "https://go.dev/doc/go1.24",
    "type": "doc"
  },
  {
    "title": "Node.js 11.0.0 Release Notes",
    "author": "OpenJS Foundation (Node.js)",
    "url": "https://nodejs.org/en/blog/release/v11.0.0",
    "type": "doc"
  },
  {
    "title": "Node.js Command-line API: UV_THREADPOOL_SIZE",
    "author": "OpenJS Foundation (Node.js docs)",
    "url": "https://nodejs.org/api/cli.html",
    "type": "doc"
  },
  {
    "title": "libuv Thread pool",
    "author": "libuv contributors",
    "url": "https://docs.libuv.org/en/v1.x/threadpool.html",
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
    "title": "GopherCon 2018: The Scheduler Saga - Kavya Joshi",
    "channel": "Gopher Academy",
    "url": "https://www.youtube.com/watch?v=YHRO5WQGh0k",
    "duration": "30:48"
  },
  {
    "title": "What the heck is the event loop anyway? | Philip Roberts | JSConf EU",
    "channel": "JSConf",
    "url": "https://www.youtube.com/watch?v=8aGhZQkoFbQ"
  },
  {
    "title": "Morning Keynote- Everything You Need to Know About Node.js Event Loop - Bert Belder, IBM",
    "channel": "node.js",
    "url": "https://www.youtube.com/watch?v=PNa9OMajw9w"
  }
],
  interviewQuestion: {
    question: "What is the difference between concurrency and parallelism, and how do Go's runtime scheduler (GMP model) and Node's event loop manage them?",
    tips: `- Definição clara: Concorrência é lidar com muitas coisas ao mesmo tempo (composição e estrutura). Paralelismo é fazer muitas coisas ao mesmo tempo fisicamente (execução simultânea em múltiplos cores de CPU).
- No Node.js: concorrência por cooperação com I/O não bloqueante na thread principal do Event Loop. Pra ter paralelismo de CPU real no Node, precisa subir múltiplos processos (cluster) ou Worker Threads.
- No Go: o Go tem paralelismo e concorrência nativos. O runtime dele usa o modelo **GMP** (Goroutines, Machines/threads do OS, Processors lógicos). O scheduler do Go aloca milhares de goroutines leves em poucas threads do sistema operacional, distribuindo-as por todos os núcleos da máquina automaticamente.

Note: two clarifications. (1) Node can also run CPU work in parallel through child processes, and the libuv thread pool runs some native CPU-heavy work (such as async crypto.pbkdf2) in parallel, but your own JavaScript only runs in parallel with worker threads or multiple processes. (2) By default GOMAXPROCS equals the logical CPUs available to the process; since Go 1.25, on Linux, it is also capped by the container's cgroup CPU limit, so in a container it is not necessarily the number of cores of the machine.`,
  },
  followUps: [
  {
    "question": "What happens when a goroutine makes a blocking syscall, for example a file read on Linux?",
    "answerOutline": "- The goroutine and its OS thread (M) enter the kernel and block together. Network I/O is different: it goes through the netpoller, which parks only the goroutine.\n- The P is detached from that M. If the P has runnable goroutines or other work, the runtime hands it to another M (reusing an idle thread or creating one), so the other goroutines keep running.\n- sysmon retakes Ps that stay in syscalls, in case the handoff did not happen promptly.\n- When the syscall returns, the goroutine tries to get its old P or any idle P. If none is free, it goes to the global run queue and the M sleeps.\n- GOMAXPROCS does not limit threads blocked in syscalls; there is only a high safety cap on the total number of threads."
  },
  {
    "question": "Is Node.js single-threaded?",
    "answerOutline": "- Your JavaScript runs on one main thread, one callback at a time, and each callback runs to completion. That is what people mean by single-threaded.\n- The process has more threads: the libuv thread pool (default 4) for fs, dns.lookup, async crypto and zlib, plus internal runtime threads and any worker_threads you create.\n- Network I/O does not use the thread pool; it uses non-blocking sockets and epoll/kqueue/IOCP on the loop thread.\n- So Node is concurrent on one JavaScript thread, and parallel only through the pool, native async APIs, worker threads or multiple processes.\n- Being single-threaded removes data races between callbacks on the main thread, but not logical race conditions: two requests can read the same balance, await a save, and overwrite each other. That check-then-act race needs an atomic database update, a transaction or serialization."
  },
  {
    "question": "What is work stealing in the Go scheduler?",
    "answerOutline": "- When a P's local run queue is empty, its M looks for work elsewhere instead of going idle immediately.\n- It checks the global run queue, polls the netpoller, then tries to steal from other Ps, chosen in pseudo-random order, taking about half of a victim's local queue.\n- An M looking for work this way is called spinning, and the runtime limits spinning Ms to about half the busy Ps to avoid wasting CPU.\n- Periodically (once every 61 scheduling turns) a P checks the global queue first, so goroutines there are not starved by local work."
  },
  {
    "question": "Why could a tight loop starve other goroutines before Go 1.14?",
    "answerOutline": "- Before Go 1.14, preemption was cooperative: a goroutine was switched out at safe points, mainly function calls, plus channel operations, syscalls and similar points.\n- A loop with no function calls never reached a safe point, so with GOMAXPROCS=1 it could keep the only P forever and starve other goroutines.\n- It could also delay garbage collection, because stop-the-world needs every goroutine to stop.\n- Go 1.14 added asynchronous preemption: sysmon detects a goroutine running longer than about 10 ms and the runtime sends a signal to the thread that moves the goroutine into the scheduler.\n- You can reproduce the old behavior with GODEBUG=asyncpreemptoff=1."
  },
  {
    "question": "What is the difference between setImmediate, setTimeout(fn, 0) and process.nextTick?",
    "answerOutline": "- process.nextTick runs right after the current operation, before the event loop continues. In CommonJS it runs before promise microtasks; in ES modules top-level promise callbacks run first because the module is evaluated in the microtask queue.\n- setImmediate runs in the check phase, after the poll phase.\n- setTimeout(fn, 0) runs in the timers phase; the delay is a minimum and is clamped to 1 ms.\n- From the main module, the order between setTimeout(0) and setImmediate is non-deterministic. Inside an I/O callback, setImmediate always runs first.\n- Recursive nextTick or promise callbacks can starve I/O because those queues are drained completely before the loop continues."
  },
  {
    "question": "How would you set GOMAXPROCS in Kubernetes?",
    "answerOutline": "- On Go 1.25+ with go 1.25 or later in go.mod, GOMAXPROCS defaults to the cgroup CPU limit when it is lower than the host CPU count, rounded up, and never below 2 unless fewer CPUs are visible. It updates periodically.\n- CPU requests are ignored; only CPU limits count.\n- On older Go, or older go.mod language versions, GOMAXPROCS defaults to the node's logical CPUs, which can cause CPU throttling. Use automaxprocs or set GOMAXPROCS to the CPU limit.\n- Setting GOMAXPROCS manually disables the automatic container-aware behavior and updates.\n- Log runtime.GOMAXPROCS(0) at startup and watch CPU throttling metrics to confirm."
  },
  {
    "question": "Does await move CPU-heavy work off the event loop?",
    "answerOutline": "- No. await only yields when the awaited operation is asynchronous, such as I/O or a timer.\n- If the expression computes synchronously before returning a promise, that computation still runs on the main thread and blocks other requests.\n- Moving work off the loop requires worker threads, another process, a native async API that uses the thread pool, or handing the job to a separate worker through a queue.\n- BullMQ helps only if the CPU-heavy processor runs outside the HTTP server's event loop, for example in a separate process or a sandboxed processor."
  },
  {
    "question": "Why does Node use a thread pool for files but not for network sockets?",
    "answerOutline": "- Network sockets can be non-blocking and monitored with epoll, kqueue or IOCP, so one loop thread can wait for thousands of sockets.\n- Regular file I/O has no portable non-blocking mechanism across platforms, so libuv runs it on the thread pool.\n- dns.lookup uses the system getaddrinfo, which is blocking, so it also uses the pool; dns.resolve uses the network resolver and does not.\n- The pool defaults to 4 threads and can be changed at startup with UV_THREADPOOL_SIZE. Heavy pool usage can delay other pool tasks."
  },
  {
    "question": "Node is single-threaded, so can you have race conditions?",
    "answerOutline": "- Yes, logical race conditions. Callbacks on the main thread run to completion, one at a time, so there are no data races between them. Worker threads sharing memory through SharedArrayBuffer are a separate case.\n- When a function hits await, it pauses and other requests can run. Two requests can both read a balance of 100, both decide that withdrawing 80 is allowed, and both save 20.\n- This is the same check-then-act problem as in Go: each individual step is fine, but the whole sequence is not atomic.\n- Fix it with an atomic database update (a conditional UPDATE), a transaction with row locking, or by serializing operations for the same key. Serializing inside one process does not protect against other instances of the service."
  },
  {
    "question": "What changed in the order of microtasks and timers in Node 11?",
    "answerOutline": "- Before Node 11, Node ran all the ready timer callbacks, or all the ready immediate callbacks, and only then drained the next tick and promise queues.\n- Since Node 11, Node drains process.nextTick and then promise microtasks after each individual timer or immediate callback, to better match browser behavior.\n- With two setTimeout(0) callbacks that each print t and schedule a promise that prints p, the old order was t1, t2, p1, p2. From Node 11 on, if both timers fire in the same pass, the order is t1, p1, t2, p2.\n- Starvation is still possible in both versions: if microtasks keep scheduling more microtasks, the queues never empty and the loop cannot continue."
  },
  {
    "question": "What happens if the libuv thread pool is saturated?",
    "answerOutline": "- New pool tasks wait in a queue until a pool thread is free. The default pool has 4 threads, shared by asynchronous fs, dns.lookup, crypto and zlib operations.\n- Four long pbkdf2 or fs calls can delay unrelated work, such as DNS resolution for outgoing http.get or fetch requests, because both use dns.lookup by default when opening a connection to a hostname.\n- The event loop itself can remain free, so the symptom is slow asynchronous operations rather than blocked JavaScript. Network I/O on already established connections does not use the pool.\n- You can increase UV_THREADPOOL_SIZE before starting the process (libuv's maximum is 1024), move CPU-heavy work to worker threads, reuse connections, or use dns.resolve to avoid the pool for DNS."
  },
  {
    "question": "What does runtime.LockOSThread do, and when would you use it?",
    "answerOutline": "- It wires the calling goroutine to its current OS thread (M). Until the goroutine calls runtime.UnlockOSThread as many times as it called LockOSThread, that goroutine always runs on that thread and no other goroutine runs on it.\n- Normally the GMP scheduler can run a goroutine on different threads over time, so most Go code never needs this.\n- Use it before calling OS services or non-Go libraries, including through cgo, that depend on per-thread state or require several calls to happen on the same thread.\n- If the locked goroutine exits without unlocking, the thread is terminated. While a thread is locked to a goroutine it is unavailable to other goroutines, so the runtime may need to create more threads."
  }
],
  exercise: `## Exercise: Watch the scheduler, block the loop, and fix it

Work in a scratch folder with Go and Node installed. Record the numbers you see; they will differ by machine, but the pattern should be the same.

### Part 1: Go, GOMAXPROCS and schedtrace
1. Write a program that runs 8 goroutines, each doing a fixed CPU-bound loop (for example 2 billion integer additions), and waits for all of them with sync.WaitGroup. Print the total time.
2. Run it with GOMAXPROCS=1, 2, 4 and 8. With 1, the time should be close to 8 times one goroutine; with 8, close to the time of one goroutine, if you have 8 cores.
3. Run GOMAXPROCS=2 GODEBUG=schedtrace=100 ./app and read the output: gomaxprocs, threads, runqueue (global queue) and the per-P local queue sizes in brackets. Add scheddetail=1 once and find the P, M and G lines.
4. Print runtime.GOMAXPROCS(0) with no environment variable, and compare it with the CPU count.

### Part 2: Go, preemption
1. Build the tight-loop program from chapter 4.
2. Run it with GOMAXPROCS=1 and then with GOMAXPROCS=1 GODEBUG=asyncpreemptoff=1 timeout 5 ./preempt.
3. Confirm that the second goroutine runs in the first case and that the second case is killed by the timeout.

### Part 3: Node, blocking the event loop
1. Create an HTTP server with a /health route that responds immediately and a /block route that runs a synchronous loop for 2 seconds.
2. Call /block and, right after, /health. Measure both with curl -w '%{time_total}'. /health should take close to 2 seconds.
3. Add perf_hooks monitorEventLoopDelay({ resolution: 10 }), enable it, repeat the test, and after the loop is free again (await a short setTimeout) print h.max / 1e6. It should be around the blocking time. Do not call h.reset() right before the blocking work.
4. Fix /block by moving the work to a worker thread (or by using async crypto.pbkdf2 on the thread pool) and repeat. /health should now respond in milliseconds.

### Part 4: Node, callback ordering
1. In a CommonJS file and in an ES module, schedule setTimeout(fn, 0), setImmediate, process.nextTick and Promise.resolve().then.
2. Write down the order in each case and explain the difference using the next tick queue and the microtask queue.

### What "done" looks like
- You have a small table of Go timings per GOMAXPROCS and can explain it in terms of Ps.
- You can point at schedtrace output and say which numbers are the global queue and the local queues.
- You reproduced the pre-1.14 starvation with asyncpreemptoff=1.
- You measured /health being delayed by /block, then fixed it, and can explain why the fix works.
- You can explain the CommonJS vs ES module ordering of nextTick and promises.`,
  checklist: [
  {
    "id": "c1",
    "label": "Define concurrency vs parallelism with an example of concurrency without parallelism"
  },
  {
    "id": "c2",
    "label": "Explain G, M and P, local and global run queues, runnext, and work stealing"
  },
  {
    "id": "c3",
    "label": "Explain what happens on network I/O (netpoller) and on a blocking syscall (P handoff), and what sysmon does"
  },
  {
    "id": "c4",
    "label": "Contrast cooperative preemption before Go 1.14 with asynchronous preemption, and explain container-aware GOMAXPROCS in Go 1.25"
  },
  {
    "id": "c5",
    "label": "Describe the Node event loop phases, nextTick vs promise microtasks, and which operations use the libuv thread pool"
  },
  {
    "id": "c6",
    "label": "Explain why CPU-heavy work blocks NestJS and compare worker threads, cluster, child processes and a separate BullMQ worker"
  },
  {
    "id": "c7",
    "label": "Give the 60 to 90 second answer to Q11 and connect it to your Go and NestJS experience without inventing details"
  }
],
  sourceQuestion: 11,
};
