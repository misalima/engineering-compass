import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-memory-pprof",
  moduleId: "go-interviews",
  title: "Memory allocations and pprof",
  summary: "Measure allocations before tuning; use benchmem and pprof, not intuition.",
  status: "researched",
  reading: `## 1. Two different problems: allocation volume and retained memory

The question asks how you would *investigate and reduce* excessive memory allocations in a Go service that processes large payloads. The word "allocations" hides two different problems, and separating them is the first thing a strong answer does.

- **Allocation volume** (also called allocation rate, or churn) is how many bytes and objects the program allocates per second, or per request. Most of those objects die quickly. They still cost CPU: the allocator has to find space for them, and the garbage collector has to run more often to reclaim them. High churn shows up as CPU time in allocation and GC, and as latency spikes when goroutines have to help the GC.
- **Retained memory** (also called live memory) is the memory that is still reachable after a GC cycle: caches, buffers held by goroutines, results waiting to be sent, data structures that grow over time. Retained memory decides how much RAM the process needs, and if it keeps growing it is a leak that ends in an out-of-memory kill.

The two are independent. A handler can allocate 50 MB per request and retain almost nothing, because every buffer becomes garbage as soon as the response is written. Another handler can allocate very little per request but keep a small piece of every request forever, and its memory grows until the container is killed. They also need different measurements and different fixes, so the first investigation step is to find out which one you have, or whether you have both.

A useful mental model from the GC guide (go.dev/doc/gc-guide): the GC is a **tracing, mark-sweep, non-moving** collector. It starts from roots (globals, goroutine stacks), follows pointers, marks everything reachable as live, and then makes unmarked memory available for reuse. "Reachable" is the key word for retained memory: an object stays alive as long as *any* chain of pointers from a root reaches it, even if your code never uses it again. Several retention bugs later in this course (chapters 9 and 10) are exactly that: a tiny value that keeps a huge array reachable.

The same guide describes the cost model. The GC's memory cost is roughly the live heap plus the new heap allocated since the last cycle, and its CPU cost grows with the size of the live heap and with how often it runs. So reducing allocation volume reduces GC frequency, and reducing live memory reduces both the work per cycle and the memory footprint.

### Where memory comes from: stack and heap

Not every Go value is managed by the GC. Local variables whose lifetime the compiler can prove ends with the function are usually placed on the **goroutine stack**, which is cheap: the space is reclaimed automatically when the function returns. Values whose lifetime the compiler cannot bound are said to **escape to the heap**, and heap memory is what the GC manages. The compiler decides this with **escape analysis** (chapter 6). For this question, "allocations" almost always means heap allocations, because those are the ones counted by \`-benchmem\` and by heap profiles.

### Large payloads make both problems worse

A service that processes large payloads, such as file uploads, document extraction, exports or big JSON responses, tends to hit both problems at once:

- Buffering a whole payload means allocating memory proportional to its size, often several times over, because of copies and buffer growth.
- One large buffer that is kept alive by accident, for example through a small subslice, retains all of it.
- Concurrent requests multiply the memory: 50 simultaneous 10 MB uploads buffered in memory are 500 MB before any copies.
- A client can send a payload that is much larger than you expected, so without limits the memory use is unbounded.

The rest of this course follows the order you would use in practice: measure (chapters 2 to 5), understand where allocations come from (chapter 6), reduce them (chapters 7 to 10), control the GC and observe memory in production (chapters 11 and 12), and then put it together for the interview (chapters 13 and 14).

---

## 2. Measuring allocation volume with benchmarks

### \`-benchmem\`, \`b.ReportAllocs\` and \`b.Loop\`

A benchmark reports time per operation. To also see memory, add \`-benchmem\`, or call \`b.ReportAllocs()\` inside one benchmark. The output gains two columns:

\`\`\`text
BenchmarkAppendPrealloc-8   15001   23863 ns/op   81944 B/op   2 allocs/op
\`\`\`

- **B/op** is the number of heap bytes allocated per iteration.
- **allocs/op** is the number of heap allocations per iteration.

\`go test\` documents that allocations made in C or with \`C.malloc\` are not counted. \`b.ReportAllocs\` has existed since Go 1.1.

Since **Go 1.24**, benchmarks can use \`for b.Loop() { ... }\` instead of \`for i := 0; i < b.N; i++\`. The documentation gives two advantages. The benchmark function runs once per \`-count\`, so expensive setup before the loop runs once. And inside the loop, "arguments to and results from function calls and assigned variables within the loop are kept alive, preventing the compiler from fully optimizing away the loop body." The loop condition must be written exactly as \`b.Loop()\`. Go 1.26 fixed a problem where \`b.Loop\` prevented inlining in the loop body, which "could lead to unanticipated allocation and slower benchmarks", so on Go 1.24 and 1.25 a \`b.Loop\` benchmark could report allocations that the equivalent \`b.N\` loop did not.

A typical allocation benchmark:

\`\`\`go
func BenchmarkStringsBuilder(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		var sb strings.Builder
		for _, p := range parts {
			sb.WriteString(p)
		}
		sink = sb.String()
	}
}
\`\`\`

The package-level \`sink\` is a common extra precaution for \`b.N\` loops: assigning the result to a global keeps the compiler from eliminating the work. With \`b.Loop\`, results assigned inside the loop are kept alive anyway.

### Benchmarks measure volume, not retained memory

\`B/op\` counts bytes **allocated**, whether or not they are still alive at the end. A streaming decoder that allocates a small object for each element and drops it immediately can show many allocs/op while retaining almost nothing. A cache that allocates once and keeps the result shows few allocs/op but retains everything. So use benchmarks to compare the allocation cost of two implementations of the same operation, and use live-heap measurements and \`inuse_space\` profiles (chapters 4 and 5) for retained memory.

### Comparing runs with benchstat

Single benchmark runs vary with CPU frequency, background load and GC timing. Run each benchmark several times with \`-count\`, save the output, and compare with **benchstat** (\`golang.org/x/perf/cmd/benchstat\`):

\`\`\`bash
go test -bench=. -benchmem -count=10 > old.txt
# change the code
go test -bench=. -benchmem -count=10 > new.txt
benchstat old.txt new.txt
\`\`\`

benchstat shows the median of each metric for each file and, with two files, the percentage change. When a difference is likely to be noise, it prints \`~\` instead of a percentage. Look at \`sec/op\`, \`B/op\` and \`allocs/op\` together: an optimization that reduces allocations but makes the code slower, or the reverse, is a trade-off you should be able to explain.

### Measured examples

All numbers in this course marked as measured come from runs on this machine with Go 1.27.3 (linux/amd64, 8 CPUs), using \`b.Loop\` and six runs per benchmark unless noted. Absolute times depend on the machine; the allocation counts are the stable part.

| Benchmark | Time per op | B/op | allocs/op |
|---|---|---|---|
| \`io.ReadAll\` of an 8 MiB payload | 23.9 ms | 16.27 MiB | 32 |
| \`io.Copy\` of the same payload to a writer that reads every byte | 19.5 ms | 32.08 KiB | 5 |
| Same \`io.Copy\`, with a 32 KiB buffer reused across iterations | 19.7 ms | 80 B | 4 |
| Append 10,000 ints, no preallocation | 79.2 µs | 357,649 B | 20 |
| Append 10,000 ints, \`make([]int, 0, 10000)\` | 23.9 µs | 81,944 B | 2 |
| Fill a map with 10,000 entries, \`make(map[int]int)\` | 522 µs | 591,675 B | 81 |
| Fill a map with 10,000 entries, \`make(map[int]int, 10000)\` | 182 µs | 295,600 B | 34 |
| Concatenate 1,000 strings with \`+=\` | 1.92 ms | 8,470,432 B | 1,000 |
| Same with \`strings.Builder\` | 18.6 µs | 62,976 B | 17 |
| Same with \`strings.Builder\` and \`Grow\` | 6.5 µs | 16,400 B | 2 |
| Same with \`strings.Join\` | 8.8 µs | 16,400 B | 2 |
| \`string(b)\` for a 4,096-byte slice, result stored | 1.24 µs | 4,112 B | 2 |
| \`string(b) == "kk"\` | 1.9 ns | 0 B | 0 |
| New \`bytes.Buffer\` per operation, parallel | 1.54 µs | 4,096 B | 1 |
| \`bytes.Buffer\` from a \`sync.Pool\`, parallel | 60 ns | 0 B | 0 |

The later chapters explain each row. Two things to notice now: preallocation and builders reduce both allocations and time, and the streaming copy allocates about 500 times fewer bytes than \`io.ReadAll\` for the same 8 MiB.

### A trap when benchmarking streaming copies

If you benchmark \`io.Copy(io.Discard, r)\` to measure streaming, the result can be meaningless. \`io.Discard\` implements \`io.ReaderFrom\` "as an optimization so Copy to io.Discard can avoid doing unnecessary work", and \`bytes.Reader\` implements \`io.WriterTo\`. In a run on this machine, copying an 8 MiB \`bytes.Reader\` to \`io.Discard\` took about 35 ns per operation, which is impossible if 8 MiB were really moved. Use a writer that actually reads the bytes, such as one that computes a checksum, and a reader that does not implement \`WriterTo\`, as a network body would not. The streaming rows in the table above were measured that way.

---

## 3. Allocation volume versus retained memory in one example

JSON decoding shows the difference clearly. Consider a JSON array of 50,000 objects, about 4.5 MB in total. One version decodes the whole array with \`json.Unmarshal\` and keeps the result. The other streams the array with \`json.Decoder\`, decoding one element at a time and discarding each element:

\`\`\`go
func decodeAll(data []byte) (int, error) {
	var items []item
	if err := json.Unmarshal(data, &items); err != nil {
		return 0, err
	}
	return len(items), nil
}

func decodeStream(data []byte) (int, error) {
	dec := json.NewDecoder(bytes.NewReader(data))
	if _, err := dec.Token(); err != nil { // opening '['
		return 0, err
	}
	n := 0
	for dec.More() {
		var it item
		if err := dec.Decode(&it); err != nil {
			return n, err
		}
		n++ // process it here; nothing is kept
	}
	_, err := dec.Token() // closing ']'
	return n, err
}
\`\`\`

Measured on this machine:

- **Allocation volume:** \`json.Unmarshal\` made about 50,190 allocations per call, and the streaming decoder about 100,170. The streaming version allocates *more* objects, because each \`Decode\` into a new \`item\` and each \`Token\` call has its own overhead.
- **Retained memory:** after decoding, with a GC forced, the \`Unmarshal\` version kept about 3.5 MB of live heap for the 50,000 items, while the streaming version kept essentially nothing (0 to 16 bytes above the baseline), because each item became garbage as soon as the next one was decoded.

So if the goal is to compute something over the elements, such as a count, a sum or a validation, streaming reduces *retained* memory a lot even though it allocates more in total. If the goal is to return the whole list, you need the list in memory anyway, and streaming does not help. Always state which resource you are optimizing.

---
## 4. Heap profiles and the four sample types

### What a heap profile records

The runtime's memory profiler samples heap allocations and records the stack trace where each sampled allocation happened. It does not record every allocation: \`runtime.MemProfileRate\` "controls the fraction of memory allocations that are recorded", and the profiler "aims to sample an average of one allocation per MemProfileRate bytes allocated". The default is \`512 * 1024\`, one sample per 512 KiB on average. The Go blog post "Profiling Go Programs" explains that this sampling is why profile totals are approximations. For finding hot spots that is enough. To record every allocation, set the rate to 1, for example with \`-memprofilerate=1\` in tests, which is more expensive. Change the rate only once, as early as possible, because the tools assume it is constant.

Each profile stores four values for every sampled stack, and these are the **sample types**:

| Sample type | What it counts | Use it to find |
|---|---|---|
| \`alloc_space\` | Bytes allocated since the program started, including memory that has since been freed | Allocation volume: which code produces the most garbage |
| \`alloc_objects\` | Number of objects allocated since the program started, including freed ones | Many small allocations, which cost CPU per object |
| \`inuse_space\` | Bytes of sampled objects that are still alive | Retained memory and leaks |
| \`inuse_objects\` | Number of sampled objects that are still alive | Retained objects, for example leaked goroutine-held structures |

The GC guide says that for reducing GC costs, \`alloc_space\` "is typically the most useful view as it directly corresponds to the allocation rate". For a leak or high memory use, look at \`inuse_space\`.

### "heap" and "allocs" are the same data with different defaults

The \`runtime/pprof\` documentation says the heap profile "tracks both the allocation sites for all live objects in the application memory and for all objects allocated since the program start", and that the allocs profile "is the same as the heap profile but changes the default pprof display to -alloc_space". So:

- \`/debug/pprof/heap\` defaults to \`inuse_space\`.
- \`/debug/pprof/allocs\` defaults to \`alloc_space\`.
- \`go test -memprofile\` writes an allocation profile whose default is \`alloc_space\`. In a profile collected on this machine, the raw header listed \`alloc_space/bytes[dflt]\`.

In \`go tool pprof\`, switch views with \`-sample_index=inuse_space\` (or \`-inuse_space\`), \`-alloc_objects\`, and so on, or with the \`sample_index\` command in interactive mode.

### The heap profile is a snapshot as of the last GC

The \`runtime/pprof\` documentation says: "The heap profile reports statistics as of the most recently completed garbage collection; it elides more recent allocation to avoid skewing the profile away from live data and toward garbage." Two consequences:

- Objects allocated after the last GC are not yet counted as live or dead in the inuse values. If you want the inuse numbers to reflect the current state, force a GC first. The HTTP endpoint accepts \`gc=1\` for that, and the \`runtime/pprof\` example for writing a memory profile calls \`runtime.GC()\` before writing it.
- \`runtime.ReadMemStats\`, by contrast, "is up to date as of the call", unlike a heap profile.

### Collecting profiles from tests and benchmarks

\`\`\`bash
# Allocation profile from a benchmark, plus allocation counts per operation
go test -bench=BenchmarkDecode -benchmem -memprofile mem.prof -o bench.test .
go tool pprof -http=:8080 bench.test mem.prof

# Compare allocation counts of all allocations
go test -bench=BenchmarkDecode -benchmem -memprofilerate=1 -memprofile mem.prof -o bench.test .
\`\`\`

Go profiles are already symbolized: they store function names and file and line locations, so \`top\` and \`list\` show source lines without the binary. \`go test\` documents that \`-memprofile\` "writes test binary as -c would", so the test binary (\`<package>.test\`) is already left in the current directory. The binary matters for disassembly views such as \`disasm\`, which need the machine code; \`-o\` lets you choose its name and location.

A standalone program can write a profile itself:

\`\`\`go
f, err := os.Create("mem.prof")
if err != nil {
	return err
}
defer f.Close()
runtime.GC() // get up-to-date statistics
// Lookup("allocs") defaults to alloc_space; Lookup("heap") defaults to inuse_space.
return pprof.Lookup("heap").WriteTo(f, 0)
\`\`\`

### Collecting profiles from a running service with \`net/http/pprof\`

Importing \`net/http/pprof\` for its side effects registers handlers under \`/debug/pprof/\` on \`http.DefaultServeMux\`. Useful requests:

\`\`\`bash
go tool pprof -http=:8080 http://localhost:6060/debug/pprof/heap
curl -s 'http://localhost:6060/debug/pprof/heap?gc=1' > heap.pb.gz
curl -s http://localhost:6060/debug/pprof/allocs > allocs.pb.gz
go tool pprof -http=:8080 http://localhost:6060/debug/pprof/goroutine
\`\`\`

The package documentation notes that since Go 1.22 all these paths must be requested with GET. If your server uses its own mux, as many frameworks and routers do, the handlers are not registered automatically, and you register them yourself with \`pprof.Handler\`, \`pprof.Index\` and the other exported handlers.

### Exposing pprof safely

pprof endpoints reveal internals: stack traces, function names, source paths, command-line arguments (\`/debug/pprof/cmdline\`), and in goroutine dumps raw argument values. A CPU profile or trace request also costs performance while it runs. The \`runtime/pprof\` example starts the profiling server on \`localhost:6060\`, and that is the pattern to follow:

- **Never register pprof on the public listener.** If you import \`net/http/pprof\` and serve \`http.DefaultServeMux\` on a public port, the endpoints are public.
- **Use a separate admin server** bound to localhost or to a private interface, reachable only through \`kubectl port-forward\`, an SSH tunnel or an internal network:

\`\`\`go
func startAdminServer() {
	mux := http.NewServeMux()
	mux.HandleFunc("/debug/pprof/", pprof.Index)
	mux.HandleFunc("/debug/pprof/profile", pprof.Profile)
	mux.Handle("/debug/pprof/heap", pprof.Handler("heap"))
	mux.Handle("/debug/pprof/allocs", pprof.Handler("allocs"))
	mux.Handle("/debug/pprof/goroutine", pprof.Handler("goroutine"))
	srv := &http.Server{
		Addr:              "localhost:6060",
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("admin server: %v", err)
		}
	}()
}
\`\`\`

- If the admin port must be reachable from elsewhere, put authentication and network policy in front of it.

The diagnostics guide says profiling in production is possible and that the overhead depends on the profile; heap profiles are based on sampling that is always on at the default rate, so collecting a heap profile is cheap compared with CPU profiling.

---

## 5. Reading profiles with \`go tool pprof\`

### \`top\`: which functions allocate

\`top\` lists functions by the selected sample type. \`flat\` is the memory allocated directly in that function, and \`cum\` is the memory allocated in that function and everything it calls.

\`\`\`text
(pprof) top
      flat  flat%   sum%        cum   cum%
   76.29MB 89.25% 89.25%    76.29MB 89.25%  reflect.growslice
    5.19MB  6.07% 95.32%     5.19MB  6.07%  bytes.growSlice
\`\`\`

Runtime and library functions such as \`reflect.growslice\`, \`runtime.mallocgc\` or \`bytes.growSlice\` often appear at the top, because they are where the allocation happens. They tell you *what* was allocated (a slice grew), not *why*. To find your own code, look at \`cum\` for your packages, use \`top -cum\`, or use \`peek\`:

\`\`\`text
(pprof) peek decodeAll
\`\`\`

\`peek\` shows the callers and callees of matching functions, which connects a library allocation to the code that caused it.

### \`list\`: which line allocates

\`list\` shows a function's source with the allocation attributed to each line:

\`\`\`text
(pprof) list decodeAll
         .          .     36:func decodeAll(data []byte) {
         .          .     37:	var items []item
         .    76.29MB     38:	_ = json.Unmarshal(data, &items)
         .          .     39:	retained = append(retained, items)
\`\`\`

This output is from a benchmark on this machine where \`decodeAll\` unmarshaled a JSON array and appended the result to a package-level slice that was never emptied, 20 iterations. The allocation is attributed to the \`json.Unmarshal\` line, which is where your code asked for it.

### Comparing \`alloc_space\` and \`inuse_space\`

Using the same benchmark, with the results kept in that slice:

- \`-alloc_space\`: about 85 MB total, 76 MB of it in \`reflect.growslice\` under \`json.Unmarshal\`.
- \`-inuse_space\`: about 18.6 MB total, 17.1 MB in \`reflect.growslice\` under \`json.Unmarshal\`.

The same allocation site dominates both views, but the inuse number is much smaller than the allocated total, because \`alloc_space\` adds up everything allocated during the run, while \`inuse_space\` counts only the sampled objects that were still reachable at the end. When the benchmark was changed so that the decoded items were not kept, \`inuse_space\` no longer showed the decoding at all: only about 2.5 MB of runtime allocations remained. That is the practical way to tell churn from retention: **if a site is large in \`alloc_space\` but small or absent in \`inuse_space\`, it produces garbage; if it is large in \`inuse_space\`, it retains memory.**

### Graphs, web UI and flame graphs

- \`go tool pprof -http=:8080 profile.pb.gz\` opens a web UI with several views.
- The **graph** view draws the call graph, with nodes sized by their sample value.
- The **flame graph** view draws each stack as a column of boxes. The width of a box is proportional to the memory attributed to that stack, and the vertical axis is the call stack, with callers below callees. Wide boxes at the top are allocation sites; wide boxes lower down are functions whose call trees allocate a lot. Clicking a box zooms into that subtree.
- Since **Go 1.26**, the web UI opened with \`-http\` defaults to the flame graph view. The graph view is still available under "View -> Graph".
- \`weblist\` shows source code annotated with samples in the browser.

Flame graphs are good for seeing which request paths dominate. For exact numbers per line, \`top\` and \`list\` are more precise.

### Diffing profiles: \`-diff_base\` and \`-base\`

To see what changed between two moments, take two profiles and subtract the first from the second:

\`\`\`bash
curl -s 'http://localhost:6060/debug/pprof/heap?gc=1' > before.pb.gz
# wait, or reproduce the suspected workload
curl -s 'http://localhost:6060/debug/pprof/heap?gc=1' > after.pb.gz
go tool pprof -inuse_space -diff_base before.pb.gz after.pb.gz
\`\`\`

Positive values are stacks that grew, and negative values are stacks that shrank. For retained memory, compare \`inuse_space\` of two heap profiles taken after a GC. This is the standard way to find a leak: if memory keeps growing, the stacks that grow between two snapshots point to the code that retains it. \`go tool pprof\` accepts both \`-diff_base\` and \`-base\` for a base profile to subtract.

In a comparison on this machine, diffing the \`inuse_space\` of the benchmark that kept its results against the streaming benchmark showed about 17.5 MB more in \`reflect.growslice\` under \`json.Unmarshal\`, which is the retained decoded data.

### A workflow for a service with large payloads

1. **Confirm the symptom.** Is memory high and stable, growing over time, or is CPU high with GC activity? Look at container memory, GC metrics (chapter 12) and latency.
2. **Take a first look with \`GODEBUG=gctrace=1\`, before opening pprof.** It prints one line per GC to standard error and answers "is the GC the problem?" in seconds. The runtime documentation gives the format as:

   \`\`\`text
   gc # @#s #%: #+#+# ms clock, #+#/#/#+# ms cpu, #->#-># MB, # MB goal, # MB stacks, #MB globals, # P
   \`\`\`

   The fields that matter most here: \`#\` is the GC number, \`@#s\` the seconds since program start, and the next \`#%\` the percentage of time spent in GC since program start. \`#->#-># MB\` is the heap size at GC start, at GC end, and the live heap. \`# MB goal\` is the goal heap size for the next cycle. The clock and CPU groups are the wall-clock and CPU times of the GC phases. A line ending in \`(forced)\` comes from a \`runtime.GC()\` call. This line was printed on this machine by a program that keeps about 100 MiB live and allocates about 2 GiB of short-lived 1 MiB blocks:

   \`\`\`text
   gc 24 @0.179s 1%: 0.034+0.14+0.037 ms clock, 0.27+0/0.13/0.090+0.29 ms cpu, 201->202->102 MB, 204 MB goal, 0 MB stacks, 0 MB globals, 8 P
   \`\`\`

   It says: GC number 24, at 0.179 s, with 1% of time spent in GC so far; the heap was 201 MB at the start of the cycle, 202 MB at the end, and 102 MB was live; the goal was 204 MB, about twice the live heap, as expected with \`GOGC=100\`. GC cycles were about 10 ms apart (gc 23 at 0.168 s), so the program allocates garbage quickly, but the GC costs only about 1% of CPU. That points to allocation volume rather than a leak, and says the GC itself is not eating the CPU. If instead the live heap grew from line to line, you would look for retention.
3. **Decide volume or retention.** Take a heap profile. Compare \`alloc_space\` and \`inuse_space\`, and use GC metrics (chapter 12) if you cannot run with \`gctrace\`.
4. **Find the allocation sites.** Use \`top\`, \`peek\` and \`list\`, and focus on the endpoints that handle large payloads.
5. **For growth over time,** diff two heap profiles with \`-diff_base\` using \`inuse_space\`. Also check the goroutine profile, because leaked goroutines retain their stacks and anything they reference (chapter 12).
6. **Fix the cause,** for example by streaming, limiting input size, preallocating, or removing unintended retention.
7. **Verify** with benchmarks and benchstat for volume, and with heap profiles and memory metrics under the same load for retention.

---
## 6. Escape analysis: finding out why something is allocated on the heap

### What escape analysis decides

Escape analysis is the compiler pass that decides whether a value can live on the stack or must be allocated on the heap. The GC guide lists typical reasons for escaping: the compiler cannot determine the lifetime, for example because a pointer to a local variable is returned or stored somewhere that outlives the function, or because the size is determined at run time. Escaping is transitive: a value referenced by another value that escapes must also escape. The guide also warns that it "would be fragile and difficult to try to enumerate precisely when values escape: the algorithm itself is fairly sophisticated and changes between Go releases." So treat escape rules as tendencies, and check with the compiler.

### Asking the compiler: \`-gcflags=-m\`

\`\`\`bash
go build -gcflags=-m .
go build -gcflags='-m=2' .   # more detail, including why
go test -gcflags=-m -c -o /dev/null .   # include test files
\`\`\`

Use \`-gcflags=-m\` without rebuilding cache surprises: the output goes to stderr. Examples compiled on this machine with Go 1.27.3:

\`\`\`go
type point struct{ X, Y int }

// staysOnStack returns a value, not a pointer.
func staysOnStack() int {
	p := point{X: 1, Y: 2}
	return p.X + p.Y
}

// returnsPointer returns a pointer to a local variable.
func returnsPointer() *point {
	p := point{X: 1, Y: 2}
	return &p
}

// boxed stores an int in an interface.
func boxed(n int) string {
	return fmt.Sprint(n)
}

// notBoxed formats an int without an interface.
func notBoxed(n int) string {
	return strconv.Itoa(n)
}

// smallSlice has a constant size.
func smallSlice() int {
	b := make([]byte, 64)
	b[0] = 1
	return int(b[0])
}

// closure captures a local variable and outlives the call.
func closure() func() int {
	n := 0
	return func() int {
		n++
		return n
	}
}
\`\`\`

The compiler reported, among other lines:

\`\`\`text
./escape.go:18:2: moved to heap: p
./escape.go:24:19: ... argument does not escape
./escape.go:24:20: n escapes to heap
./escape.go:34:11: make([]byte, 64) does not escape
./escape.go:48:2: moved to heap: n
./escape.go:49:9: func literal escapes to heap
\`\`\`

And the benchmarks confirmed it (measured on this machine):

| Function | B/op | allocs/op |
|---|---|---|
| \`staysOnStack\` | 0 | 0 |
| \`returnsPointer\` | 16 | 1 |
| \`boxed\` (\`fmt.Sprint\`) | 18 | 2 |
| \`notBoxed\` (\`strconv.Itoa\`) | 16 | 1 |
| \`smallSlice\` | 0 | 0 |
| \`closure\` | 24 | 2 |

What each line means:

- **Returning a pointer to a local** moves \`p\` to the heap, because the caller receives a pointer that lives after the function returns. Returning the value instead avoids that allocation.
- **Interfaces can cause boxing.** Passing an \`int\` to \`fmt.Sprint\`, whose parameter is \`...any\`, requires storing the integer in an interface value, and the compiler reports "n escapes to heap". \`strconv.Itoa\` takes an \`int\` directly and only allocates the result string. In hot paths that format numbers, typed functions such as \`strconv\` avoid the boxing.
- **Closures** that outlive the function and capture variables move those variables to the heap, and the function literal itself is allocated.

### "Does not escape" does not always mean "no allocation"

Escape analysis output describes whether a variable's storage must outlive the function, but the backing array of a slice can still end up on the heap. Since **Go 1.25**, the compiler handles a non-escaping \`make([]T, n)\` whose size \`n\` is not constant with a hybrid approach: it reserves a small buffer on the stack, 32 bytes by default (\`VariableMakeThreshold\` in the compiler), and generates a run-time check. If \`n * sizeof(T) <= 32\`, the slice uses that stack buffer and nothing is allocated on the heap. If the requested size is larger, the backing array is allocated on the heap, even though \`-gcflags=-m\` still reports "does not escape". A constant size is different: the compiler can put a constant-size backing array on the stack directly, within the usual stack size limits.

Measured on this machine with Go 1.27.3, with a function that created \`make([]byte, dynSize)\` from a package variable, used it locally and returned only one byte. The compiler reported \`make([]byte, dynSize) does not escape\` for every size:

| Size \`n\` | B/op | allocs/op |
|---|---|---|
| 16 | 0 | 0 |
| 32 | 0 | 0 |
| 33 | 48 | 1 |
| 64 | 64 | 1 |

The same function with the constant 64 written in the source allocated nothing. With \`make([]int64, dynSize)\`, 4 elements (32 bytes) allocated nothing and 5 elements (40 bytes) allocated 48 B, which confirms that the limit is on bytes, not on the number of elements. The 48 B/op for 33 bytes is the size class the allocator rounds up to.

Go 1.25 and Go 1.26 both note that "the compiler can now allocate the backing store for slices on the stack in more situations", so this behavior changes between releases. The practical rule: **use \`-gcflags=-m\` to understand why, and \`-benchmem\` to know how much.** Do not conclude from "does not escape" alone that a line allocates nothing.

### When escape analysis matters for large payloads

For large payloads, the expensive allocations are usually the payload buffers themselves, which are large and often escape because they are returned, stored or passed through interfaces such as \`io.Reader\`. Escape analysis is most useful for the many small allocations around them: pointers returned from helpers, boxing in logging or formatting, closures created per request. Use heap profiles to decide whether those small allocations matter before rewriting code for escape analysis, because the changes can make code less clear.

---

## 7. Streaming instead of buffering large payloads

### Buffering versus streaming

The simplest way to process an input is to read all of it into memory:

\`\`\`go
data, err := io.ReadAll(r)
if err != nil {
	return err
}
return process(data)
\`\`\`

This is fine for small inputs, and sometimes necessary, for example when a parser needs random access to the whole file. But for large payloads it means memory proportional to the payload size for every concurrent request, plus extra copies while the buffer grows.

Streaming processes the input in small pieces:

\`\`\`go
func copyToChecksum(w io.Writer, r io.Reader) (int64, error) {
	return io.Copy(w, r) // uses a 32 KiB buffer internally
}
\`\`\`

\`io.Copy\` copies from \`src\` to \`dst\` until EOF. Unless the reader implements \`io.WriterTo\` or the writer implements \`io.ReaderFrom\`, it allocates one buffer, 32 KiB by default, and reuses it for the whole copy. Measured on this machine with an 8 MiB payload, \`io.ReadAll\` allocated 16.27 MiB and 32 allocations per operation, while \`io.Copy\` to a writer that reads every byte allocated 32.08 KiB and 5 allocations. Reusing a 32 KiB buffer across calls with \`io.CopyBuffer\` brought it down to 80 B and 4 allocations.

Why does \`io.ReadAll\` allocate about twice the payload size? Its source starts with a 512-byte slice and, when that fills up, moves to new intermediate slices whose size grows by half each time, keeping the old chunks. At the end it allocates a final slice of exactly the total size and copies all chunks into it. So the peak memory during \`ReadAll\` is larger than the result, and the total allocated is larger still.

### \`io.Reader\` and \`io.Writer\` as the streaming interfaces

Functions that accept \`io.Reader\` and write to \`io.Writer\` can be composed without buffering: \`io.Copy\`, \`bufio.Reader\`, \`bufio.Scanner\`, \`gzip.NewReader\`, \`json.NewDecoder\`, \`csv.NewReader\` and many others work on streams. When you design a function that handles large payloads, prefer \`func Process(dst io.Writer, src io.Reader) error\` over \`func Process(data []byte) ([]byte, error)\`.

\`bufio\` adds buffering to reduce the number of reads or writes on the underlying stream. A \`bufio.Reader\` uses a buffer of 4096 bytes by default. \`bufio.Scanner\` is convenient for line-based input, but its default maximum token size is 64 KiB (\`bufio.MaxScanTokenSize\`), and a longer line makes \`Scan\` stop with \`bufio.ErrTooLong\`. For long lines, call \`Scanner.Buffer\` with a larger maximum, or use \`bufio.Reader.ReadSlice\`/\`ReadBytes\` and handle long lines yourself.

### JSON: \`json.Decoder\` versus \`json.Unmarshal\`

\`json.Unmarshal\` needs the whole document as a \`[]byte\`, so you must read it all first. \`json.NewDecoder(r)\` reads from an \`io.Reader\`. For a stream of JSON values, such as newline-delimited JSON, the decoder reads and decodes one value at a time.

There is a subtle limit: the decoder buffers **one complete JSON value** before decoding it. On Go 1.27, where \`encoding/json\` is backed by the v2 implementation, \`Decoder.Decode\` first calls \`jsontext.Decoder.ReadValue()\`, which reads the next complete JSON value into the decoder's internal buffer, growing that buffer until the whole value is contiguous in it, and then passes those bytes to \`jsonv2.Unmarshal\`. The older implementation, used before Go 1.27 or with \`GOEXPERIMENT=nojsonv2\`, did the same with its internal \`readValue\`, whose source comment says "Read whole value into buffer." So decoding a stream of many small values keeps memory proportional to the largest single value, but decoding one huge JSON object or one huge array as a single value still buffers that whole value. To stream a large array, iterate over its elements as in chapter 3: read the opening \`[\` with \`Token\`, then call \`Decode\` for each element while \`More()\` is true. Each element is one value, so the buffer stays proportional to the largest element.

As chapter 3 showed, streaming an array and discarding each element reduced retained memory from about 3.5 MB to nearly zero for 50,000 items, while the number of allocations roughly doubled. Streaming is about memory held at once, not necessarily about allocation count.

Since **Go 1.27**, \`encoding/json\` is backed by the new \`encoding/json/v2\` implementation, and \`encoding/json/v2\` and \`encoding/json/jsontext\` are generally available. The release notes say marshaling and unmarshaling behavior is preserved, while error message text may differ, and that unmarshaling is significantly faster. Heap profiles on Go 1.27 can therefore show frames from \`encoding/json/v2\` under \`json.Unmarshal\`, as the profiles in chapter 5 did.

If you need to decode one large value without buffering it whole, \`encoding/json/v2\` offers \`UnmarshalDecode\`, which decodes directly from a \`jsontext.Decoder\` and, for arrays, objects and structs, reads one token at a time with \`ReadToken\` instead of reading the whole value first. Both packages are in the standard library on Go 1.27, as \`encoding/json/v2\` and \`encoding/json/jsontext\`. Measured on this machine with a 3.3 MB JSON array of 50,000 objects, decoded into a type that throws the value away:

| Decoder | B/op | allocs/op |
|---|---|---|
| \`json.Decoder.Decode\` (Go 1.27 default) | 8.39 MB | 25 |
| \`json.Decoder.Decode\` with \`GOEXPERIMENT=nojsonv2\` | 8.39 MB | 21 |
| \`jsonv2.UnmarshalDecode\` with a \`jsontext.Decoder\`, skipping the value token by token | 8.7 KB | 20 |

The two \`json.Decoder\` implementations both allocate more than twice the input size, because of buffer growth while reading the whole value. The token-by-token path stays at a few kilobytes. This helps only when the destination consumes tokens as they arrive, for example a custom \`UnmarshalJSONFrom\` method or decoding into a slice or struct; a destination that needs the raw bytes of the value, such as \`json.RawMessage\`, still needs the whole value. For a large array, decoding element by element with the v1 \`json.Decoder\`, as in chapter 3, achieves the same bound without changing packages.

### Limits: never read an unbounded payload

Streaming bounds memory per read, but a handler that streams a payload into a file, a hash or a database can still be made to process gigabytes. And any code that buffers needs a maximum. Limits protect memory and are part of reducing allocations, because they cap the worst case.

On a server, use \`http.MaxBytesReader\` for request bodies:

\`\`\`go
func uploadHandler(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 10<<20) // 10 MiB
	n, err := io.Copy(io.Discard, r.Body)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			http.Error(w, "payload too large", http.StatusRequestEntityTooLarge)
			return
		}
		http.Error(w, "read error", http.StatusBadRequest)
		return
	}
	w.WriteHeader(http.StatusOK)
	fmt.Fprintln(w, n)
}
\`\`\`

\`MaxBytesReader\` "is similar to io.LimitReader but is intended for limiting the size of incoming request bodies". Unlike \`io.LimitReader\`, it returns a \`*MaxBytesError\` when the limit is exceeded, and it can ask the server to close the connection.

For other readers, such as files or client response bodies, use \`io.LimitReader\` or \`io.LimitedReader\` with **max+1** bytes, and treat a result longer than max as too large. Q17 explains why the extra byte matters: with a limit of exactly max, a truncated input and a complete input of max bytes both end with EOF. \`http.MaxBytesReader\` is for server request bodies, because it needs the \`ResponseWriter\`.

\`\`\`go
func readLimited(r io.Reader, max int64) ([]byte, error) {
	data, err := io.ReadAll(&io.LimitedReader{R: r, N: max + 1})
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > max {
		return nil, fmt.Errorf("input exceeds %d bytes", max)
	}
	return data, nil
}
\`\`\`

Limits also apply to decompressed data. A small compressed upload can expand into a very large payload, so limit the decompressed stream too, for example with \`io.LimitReader\` around a \`gzip.Reader\`.

### When buffering is the right trade-off

Some formats need the whole content. A ZIP-based format such as DOCX is read with \`archive/zip\`, whose \`NewReader\` needs an \`io.ReaderAt\` and the size. PDF readers commonly need random access too. In those cases, buffering the file is reasonable, as long as the size is limited and the number of concurrent operations is bounded. The improvement is then to avoid *extra* copies of the buffer, not to eliminate the buffer.

---
## 8. Avoiding repeated allocations: preallocation, builders and conversions

### Slice growth and preallocation

When \`append\` needs more capacity, the runtime allocates a larger array, copies the old elements and abandons the old array as garbage. In the Go 1.27.3 source, \`growslice\` computes the new capacity with \`nextslicecap\`: slices with capacity below 256 elements double, and larger slices grow more slowly, approaching about 1.25 times, with a smooth transition. Each growth allocates and copies, so building a large slice by appending one element at a time creates a series of garbage arrays.

If you know the final size, or a good upper bound, allocate it once:

\`\`\`go
// Unknown size: grows as needed.
var out []Response
for _, u := range users {
	out = append(out, toResponse(u))
}

// Known size: one allocation, no copies.
out := make([]Response, 0, len(users))
for _, u := range users {
	out = append(out, toResponse(u))
}
\`\`\`

Measured on this machine, appending 10,000 ints one by one caused 17 reallocations and ended with capacity 12,288. The benchmark allocated 357,649 B and 20 allocations per operation without preallocation, versus 81,944 B and 2 allocations with \`make([]int, 0, 10000)\`, and it was about three times faster.

Be careful with \`make([]T, len)\` versus \`make([]T, 0, len)\`. The first creates a slice of \`len\` zero values, so appending adds elements *after* them. Use length 0 and capacity \`len\` when you intend to append.

Preallocation is not free if the estimate is much too high: you reserve memory that is not used. For large payloads, an estimate based on a trusted size is good; an estimate based on a client-supplied size must be capped, or a client could make you allocate a huge slice by claiming a huge size.

### Maps

\`make(map[K]V, hint)\` allocates space for approximately \`hint\` entries up front, which avoids repeated growth and rehashing as the map fills. Measured on this machine, filling a map with 10,000 entries allocated 591,675 B and 81 allocations without a hint, and 295,600 B and 34 allocations with \`make(map[int]int, 10000)\`.

Maps never shrink when entries are deleted. A long-lived map that once held many entries keeps its buckets. If that matters, create a new map and copy the entries you still need.

### Building strings: \`strings.Builder\`

Strings are immutable, so \`s += part\` creates a new string and copies everything accumulated so far. In a loop, the total copying is quadratic in the final length.

\`strings.Builder\` accumulates bytes in a buffer and converts to a string at the end without copying: its \`String\` method returns a string that shares the builder's buffer, using \`unsafe.String\`. The documentation says a Builder "minimizes memory copying", and that you must not copy a non-zero Builder.

\`\`\`go
func join(parts []string) string {
	var sb strings.Builder
	total := 0
	for _, p := range parts {
		total += len(p)
	}
	sb.Grow(total)
	for _, p := range parts {
		sb.WriteString(p)
	}
	return sb.String()
}
\`\`\`

Measured on this machine, concatenating 1,000 strings of 16 bytes:

| Method | Time per op | B/op | allocs/op |
|---|---|---|---|
| \`+=\` in a loop | 1.92 ms | 8,470,432 B | 1,000 |
| \`strings.Builder\` | 18.6 µs | 62,976 B | 17 |
| \`strings.Builder\` with \`Grow\` | 6.5 µs | 16,400 B | 2 |
| \`strings.Join\` | 8.8 µs | 16,400 B | 2 |

\`strings.Join\` computes the total length first and allocates once, which is why it matches a builder with \`Grow\`. If you already have the pieces in a slice, \`strings.Join\` is the simplest choice.

### \`bytes.Buffer\` growth

\`bytes.Buffer\` grows in a similar way to slices. Its \`grow\` method either reslices, slides the unread data down, or allocates a larger buffer. \`Grow(n)\` guarantees space for another \`n\` bytes without another allocation, so calling it before writing a known amount avoids intermediate buffers. A \`Buffer\` that is reused across operations keeps its capacity, which is useful, but also means a buffer that once grew to handle a huge payload keeps that capacity (chapter 10).

\`Buffer.String()\` returns \`string(b.buf[b.off:])\`, which copies the bytes, unlike \`strings.Builder.String()\`. If you need the result as a string and do not need the buffer afterwards, a \`strings.Builder\` avoids that copy.

### \`[]byte\` and \`string\` conversions

Strings are immutable and byte slices are not, so converting between them normally copies. In the runtime, \`slicebytetostring\` allocates memory (unless the result does not escape and fits in a temporary buffer) and copies the bytes, and \`stringtoslicebyte\` allocates a new slice and copies the string.

Measured on this machine, \`string(b)\` for a 4,096-byte slice, with the result stored in a global, allocated 4,112 B and 2 allocations. But \`string(b) == "kk"\` allocated nothing: the compiler does not need to create a real string for a comparison, and the runtime source lists \`string(b) == "foo"\` comparisons, map lookups with \`string(k)\` and concatenations among the cases optimized to avoid the copy.

Guidelines:

- Do not convert back and forth in a loop. Pick one representation for the processing pipeline.
- For comparisons, \`bytes.Equal(b, []byte("x"))\` or the direct \`string(b) == "x"\` both avoid keeping a converted copy; the measured comparison \`bytes.Equal\` was also allocation-free.
- The \`bytes\` and \`strings\` packages often have equivalent functions, such as \`bytes.Contains\` and \`strings.Contains\`, so you can stay in one representation.
- Converting a large payload from \`[]byte\` to \`string\` duplicates it. If a function only reads the data, accept \`[]byte\` or \`io.Reader\`.

Since Go 1.20, \`unsafe.String\` and \`unsafe.Slice\` allow conversions without copying, but the result shares memory, and modifying the byte slice afterwards changes the string, which breaks the immutability that other code relies on. They are rarely worth the risk in application code.

---

## 9. Retention traps: substrings, subslices and capacity

### A small substring can keep a large string alive

Slicing a string does not copy. \`s[i:j]\` returns a string that points into the same backing memory as \`s\`. If you keep the small substring, the whole original string stays reachable, and the GC cannot free it.

\`\`\`go
// Keeps the whole document alive for as long as the id is stored.
func idOf(doc string) string {
	return doc[3:11]
}

// Copies the 8 bytes, so the document can be collected.
func idOfCopy(doc string) string {
	return strings.Clone(doc[3:11])
}
\`\`\`

Measured on this machine: extracting an 8-byte id from each of 100 documents of 1 MiB and keeping the ids made the live heap grow by about 105.7 MB when the ids were substrings, and by about 6 to 7 KB when they were copied with \`strings.Clone\`.

The same applies to slices: \`b[i:j]\` shares the backing array. Measured with the same sizes, keeping subslices retained about 105.7 MB, while \`bytes.Clone(doc[3:11])\` retained about 8 KB and \`append([]byte(nil), doc[3:11]...)\` about 8 KB.

\`strings.Clone\` and \`bytes.Clone\` were added in **Go 1.20**. The \`strings.Clone\` documentation describes exactly this use: it "can be important when retaining only a small substring of a much larger string", and it warns that "since using Clone makes a copy, overuse of Clone can make programs use more memory. Clone should typically be used only rarely, and only when profiling indicates that it is needed." Copy only when the small piece will outlive the large one, for example when it is stored in a cache or a struct that lives for a long time.

### Capacity and append

A subslice keeps the capacity of the original array too. If you append to a subslice that still has spare capacity, the append writes into the original array and can overwrite data that another slice sees. The three-index slice \`b[i:j:j]\` limits the capacity to \`j - i\`, so a later append allocates a new array instead. Measured on this machine, \`doc[:8]\` of a 1 MiB slice had \`len=8 cap=1048576\`, while \`doc[:8:8]\` had \`len=8 cap=8\`. \`slices.Clip\` returns \`s[:len(s):len(s)]\`.

Limiting capacity prevents accidental sharing on append, but the subslice still references the original array until it is reallocated. To release the large array, copy the small part.

### Other common retention sources

- **Global maps and caches without eviction.** Anything stored in a global variable is reachable from a root. A cache needs a size limit or expiration.
- **Slices of pointers or structs that contain large fields.** Reslicing a slice to remove elements does not clear the removed elements, which remain referenced by the backing array. Since Go 1.21, the built-in \`clear\` sets slice elements to their zero value, which releases those references.
- **Time and context values, request objects stored in background goroutines.** A goroutine that outlives a request and holds the request keeps everything it references alive.
- **Large buffers stored in structs for reuse** (chapter 10).

When many payloads contain the same strings, for example repeated field values, status names or identifiers, the **\`unique\`** package, added in **Go 1.23**, can intern them: \`unique.Make(s)\` returns a canonical handle, so equal strings share one copy, and entries are reclaimed when no handle references them anymore.

---
## 10. \`sync.Pool\`: reusing temporary objects

### What a Pool is

\`sync.Pool\` is "a set of temporary objects that may be individually saved and retrieved". Its purpose is "to cache allocated but unused items for later reuse, relieving pressure on the garbage collector". The documentation describes a good use as "a group of temporary items silently shared among and potentially reused by concurrent independent clients of a package", and gives \`fmt\` as an example: it keeps a store of temporary output buffers that "scales under load (when many goroutines are actively printing) and shrinks when quiescent".

The key sentence is: **"Any item stored in the Pool may be removed automatically at any time without notification."** A Pool is not a cache. You cannot rely on getting an object back, and you must be ready to create a new one.

A typical use with buffers:

\`\`\`go
var bufPool = sync.Pool{
	New: func() any {
		return new(bytes.Buffer)
	},
}

func render(w io.Writer, data Report) error {
	buf := bufPool.Get().(*bytes.Buffer)
	defer func() {
		// Do not keep unusually large buffers alive in the pool.
		if buf.Cap() > 64<<10 {
			return
		}
		buf.Reset()
		bufPool.Put(buf)
	}()

	if err := writeReport(buf, data); err != nil {
		return err
	}
	_, err := w.Write(buf.Bytes())
	return err
}
\`\`\`

The documentation's example notes that \`New\` "should generally only return pointer types, since a pointer can be put into the return interface value without an allocation".

Measured on this machine with parallel benchmarks, creating a new \`bytes.Buffer\` and growing it to 4 KiB for each operation allocated 4,096 B and 1 allocation per operation, while taking the buffer from a \`sync.Pool\` allocated 0 B and 0 allocations, and was about 25 times faster (1.54 µs versus 60 ns). Pools help most when many goroutines repeatedly allocate and discard objects of similar size.

### Why pooled objects disappear: the victim cache

The pool is emptied by the garbage collector, but not all at once. In the Go 1.27.3 source, \`poolCleanup\` runs "with the world stopped, at the beginning of a garbage collection". It drops the **victim cache** from the previous cycle, then moves the current per-P caches into the victim cache. So an object put into the pool survives the first GC in the victim cache and is dropped at the next GC if nobody took it out. The practical effect is that pooled objects live for roughly one to two GC cycles while idle.

This was visible in a measurement on this machine. Eight buffers were taken from a pool, one of them grew to 32 MiB, and all were reset and put back:

- Right after \`Put\`, the live heap was about 64 MiB above the baseline. That includes the 32 MiB buffer and a 32 MiB temporary slice that had not yet been collected.
- After one GC, about 32 MiB remained: the large pooled buffer, kept alive by the victim cache.
- After two GCs, the heap was back to the baseline: the pool had been cleared.

When the code dropped buffers larger than 64 KiB instead of putting them back, the heap was already back to the baseline after one GC.

### Gotchas

- **Huge buffers stay in the pool until it is cleared.** If one request makes a pooled buffer grow to tens of megabytes, that capacity stays allocated while the buffer sits in the pool, and under load many such buffers can accumulate. Check the capacity before \`Put\` and discard oversized buffers, as in the example above. Alternatively, use a pool only for buffers of a bounded size.
- **Reset before reuse, and consider sensitive data.** \`bytes.Buffer.Reset\` sets the length to zero but does not erase the bytes. If buffers hold tokens, personal data or other secrets, the next user of the buffer could read leftover data if it reslices the buffer without overwriting it, and the data stays in memory longer than necessary. Overwrite sensitive contents explicitly before putting the buffer back, or do not pool such buffers.
- **Do not use an object after putting it back.** Another goroutine may get it immediately. Finish all reads from \`buf.Bytes()\` before \`Put\`.
- **Do not copy a Pool** after first use.
- **Pool pointers, not values that contain pointers to large data you meant to release.** A pooled struct that references a large payload keeps that payload alive.
- **Measure first.** A pool adds complexity and the risks above. If profiling does not show allocation pressure from the objects you want to pool, the pool is not worth it. The Portuguese tips for this question say the same: use \`sync.Pool\` only if measurement justifies it.

### Pools and large payloads

For large payloads, pooling can reduce allocation volume when requests repeatedly need buffers of similar size, for example a 32 KiB copy buffer or a buffer for rendering responses. It does not reduce retained memory in a useful way if pooled buffers are large, and it can increase it. For very large, rare payloads, allocating and letting the GC reclaim is often simpler and safer.

---

## 11. GC tuning: GOGC, GOMEMLIMIT and containers

Tuning the GC does not reduce allocations, but it changes how allocation volume translates into CPU and memory. It is the right tool when the allocation pattern is acceptable but the memory or CPU balance is not, and it is a safety measure against container memory limits.

### GOGC

\`GOGC\` sets the target heap size for the next GC. The GC guide gives the formula:

\`\`\`text
Target heap memory = Live heap + (Live heap + GC roots) * GOGC / 100
\`\`\`

The default is 100, so the heap can grow to about twice the live heap (plus roots) before the next cycle completes. The guide's key takeaway: "doubling GOGC will double heap memory overheads and roughly halve GC CPU cost, and vice versa." Since **Go 1.18**, the roots, such as goroutine stacks and globals, are included; before that only the live heap counted. \`GOGC=off\` or \`debug.SetGCPercent(-1)\` disables the GC, unless a memory limit applies. The GC also has a minimum total heap size of 4 MiB.

### GOMEMLIMIT

**Go 1.19** added a soft memory limit, set with the \`GOMEMLIMIT\` environment variable or \`debug.SetMemoryLimit\`. It covers memory managed by the Go runtime, defined as \`MemStats.Sys - MemStats.HeapReleased\`, or \`/memory/classes/total:bytes - /memory/classes/heap/released:bytes\` in \`runtime/metrics\`. It does not include memory mapped by the binary itself, memory allocated by C code, or memory held by the OS on behalf of the process.

The limit is **soft**. If the live heap is too large to fit, the GC would run constantly, which the guide calls **thrashing**. To avoid that, the runtime limits GC CPU use to roughly 50% over a window, and lets memory exceed the limit instead. The guide notes that a misconfigured, too-low limit slows the program down by at most about 2x through this mechanism, but the program can still exceed the limit and be killed by the container.

The limit is respected even with \`GOGC=off\`. The guide describes the combination of a memory limit with a higher GOGC as a way to use memory efficiently in the common case while still reacting to spikes.

### Measured behavior

A small program on this machine kept a live heap of 64 MiB and then allocated about 2 GiB of short-lived 1 MiB buffers. It reported GC cycles and \`Sys - HeapReleased\` at the end:

| Settings | GC cycles | Sys - HeapReleased at end |
|---|---|---|
| \`GOGC=100\` (default) | 32 | 142 MiB |
| \`GOGC=400\` | 8 | 347 MiB |
| \`GOGC=100\`, \`GOMEMLIMIT=120MiB\` | 48 | 116 MiB |
| \`GOGC=off\`, \`GOMEMLIMIT=120MiB\` | 47 | 117 MiB |
| \`GOGC=off\`, \`GOMEMLIMIT=70MiB\` | 565 | 71 MiB |

What it shows:

- Raising GOGC reduced GC cycles from 32 to 8 but allowed memory to grow much higher.
- The memory limit kept \`Sys - HeapReleased\` near or below 120 MiB, at the cost of more GC cycles.
- With the limit close to the live heap (70 MiB for 64 MiB live), the GC ran 565 cycles. That is the thrashing risk: the program still finished, but it spent much more effort in the GC.

The end-of-run memory is not exactly the peak, but the pattern is clear and matches the guide.

### Containers

A container memory limit is enforced by the kernel, which kills the process when it exceeds the limit (an OOM kill). The Go runtime does not read the container's memory limit automatically. Since Go 1.25 the runtime considers the cgroup **CPU** bandwidth limit when choosing the default \`GOMAXPROCS\`, but there is no equivalent automatic setting for memory. So if you want \`GOMEMLIMIT\`, you set it yourself, for example from the container limit in the deployment configuration.

Two common ways to do that:

- **\`github.com/KimMachineGun/automemlimit\`**, a library that reads the Linux cgroup memory limit and calls \`debug.SetMemoryLimit\` with a ratio of it. Its README says that importing \`github.com/KimMachineGun/automemlimit\` for its side effects sets \`GOMEMLIMIT\` to **90%** of the cgroup memory limit by default, and that the \`AUTOMEMLIMIT\` environment variable can set another ratio in (0.0, 1.0] or \`off\`. The \`memlimit\` package gives more control, for example \`memlimit.WithRatio(0.9)\`.
- **The Kubernetes Downward API.** Expose the container memory limit as an environment variable with \`resourceFieldRef: limits.memory\`, then read it at startup and call \`debug.SetMemoryLimit\` with about 90% of it. Alternatively, set \`GOMEMLIMIT\` directly in the manifest, computed from the container limit.

\`\`\`yaml
env:
  - name: MEMORY_LIMIT_BYTES
    valueFrom:
      resourceFieldRef:
        resource: limits.memory
\`\`\`

\`\`\`go
if v := os.Getenv("MEMORY_LIMIT_BYTES"); v != "" {
	if limit, err := strconv.ParseInt(v, 10, 64); err == nil && limit > 0 {
		debug.SetMemoryLimit(limit * 9 / 10)
	}
}
\`\`\`

The GC guide's advice for containers:

- Set \`GOMEMLIMIT\` somewhat below the container limit, leaving **5 to 10% headroom** for memory the Go runtime does not account for.
- Do not set a memory limit to avoid OOM kills when the program is already close to its environment's limit. That "replaces an out-of-memory risk with a risk of severe application slowdown". Increase the container limit or reduce memory use instead.
- Do not set \`GOGC=off\` with a memory limit if the program shares its memory with other processes.

For large payloads, the most effective protection is still bounding the input size and the concurrency, so that the live heap cannot approach the limit. GC tuning helps with spikes, but it cannot fix a workload whose live data does not fit.

### Latency and GC CPU

The GC runs mostly concurrently with the application, with short stop-the-world phases. The guide notes that reducing GC frequency can also improve latency, because GC work includes scheduling delays while the GC uses CPU, and goroutines assisting the GC. In CPU profiles, \`runtime.mallocgc\` with more than about 15% of cumulative time suggests heavy allocation, and \`runtime.gcAssistAlloc\` above about 5% suggests the application is allocating faster than the GC can keep up.

---

## 12. Observing memory in production: \`runtime/metrics\`, \`MemStats\`, goroutine leaks and PGO

### \`runtime.MemStats\`

\`runtime.ReadMemStats\` fills a \`runtime.MemStats\` with allocator statistics. Useful fields:

- \`HeapAlloc\`: bytes of allocated heap objects, including unreachable objects not yet freed. Same as \`Alloc\`.
- \`TotalAlloc\`: cumulative bytes allocated for heap objects; it never decreases.
- \`HeapObjects\`: number of allocated heap objects.
- \`Sys\`: total bytes of memory obtained from the OS.
- \`HeapReleased\`: bytes of physical memory returned to the OS.
- \`StackInuse\`: bytes in goroutine stacks.
- \`NumGC\`, \`PauseTotalNs\`: GC counts and pause times.

\`TotalAlloc\` is a volume measure, and \`HeapAlloc\` after a GC is a retention measure. \`Sys\` is virtual memory reserved, and not all of it is backed by physical memory, so it can be larger than the process's resident memory.

### \`runtime/metrics\`

**Go 1.16** added \`runtime/metrics\`, "a stable interface to access implementation-defined metrics exported by the Go runtime". Metrics are named by strings such as \`/gc/heap/live:bytes\`. Useful ones for this topic:

| Metric | Meaning |
|---|---|
| \`/gc/heap/live:bytes\` | Live heap size |
| \`/gc/heap/goal:bytes\` | Heap size goal for the next GC |
| \`/gc/heap/allocs:bytes\`, \`/gc/heap/allocs:objects\` | Cumulative allocated bytes and objects |
| \`/gc/heap/objects:objects\` | Number of live objects |
| \`/gc/cycles/total:gc-cycles\` | Number of completed GC cycles |
| \`/gc/pauses:seconds\` | Distribution of GC pauses |
| \`/memory/classes/total:bytes\` | Total memory mapped by the runtime |
| \`/memory/classes/heap/released:bytes\` | Heap memory returned to the OS |
| \`/memory/classes/heap/stacks:bytes\` | Memory used for goroutine stacks |
| \`/sched/goroutines:goroutines\` | Number of goroutines |
| \`/gc/gogc:percent\`, \`/gc/gomemlimit:bytes\` | Current GC settings |

\`\`\`go
samples := []metrics.Sample{
	{Name: "/gc/heap/live:bytes"},
	{Name: "/gc/heap/allocs:bytes"},
	{Name: "/memory/classes/total:bytes"},
	{Name: "/memory/classes/heap/released:bytes"},
	{Name: "/sched/goroutines:goroutines"},
}
metrics.Read(samples)
live := samples[0].Value.Uint64()
allocated := samples[1].Value.Uint64()
runtimeMemory := samples[2].Value.Uint64() - samples[3].Value.Uint64()
goroutines := samples[4].Value.Uint64()
_, _, _, _ = live, allocated, runtimeMemory, goroutines
\`\`\`

Compared with \`ReadMemStats\`, \`runtime/metrics\` has a documented, stable naming scheme, exposes histograms such as pause distributions, and lets you read only the metrics you need. \`ReadMemStats\` is still fine for quick debugging and tests. Export the metrics to your monitoring system and alert on trends, such as live heap or goroutine count growing over hours.

\`GODEBUG=gctrace=1\` prints one line per GC to standard error, with heap sizes at the start and end of the cycle, the live heap, the goal and CPU times. It is useful for a quick look in a development or staging environment.

### When RSS is much larger than the heap profile

A common production question is: pprof shows 100 MB in use, but the container reports 400 MB of RSS (resident set size). Why? Because \`inuse_space\` is only the sampled live heap: the memory occupied by heap objects that were still reachable. The process RSS includes more:

- **Heap growth up to the next GC.** With \`GOGC=100\`, the heap can grow to about twice the live heap before the next cycle, so between cycles the heap holds live objects plus garbage not yet collected.
- **Free spans not yet returned to the OS.** After a GC, memory freed by the collector stays with the runtime until the scavenger returns it, which happens gradually. \`HeapIdle - HeapReleased\` estimates this memory.
- **Fragmentation.** Spans in use can be partly empty. \`HeapInuse - HeapAlloc\` is an upper bound on fragmentation.
- **Goroutine stacks**, reported as \`StackSys\` or \`/memory/classes/heap/stacks:bytes\`.
- **Runtime metadata**, such as GC metadata and span structures.
- **Memory allocated outside the Go heap**, for example by cgo or by memory mapping, which the heap profile does not see at all.

To compare, read \`/memory/classes/...\` from \`runtime/metrics\`, or \`MemStats\`: \`HeapInuse\`, \`HeapIdle - HeapReleased\`, \`StackSys\` and \`Sys\`. Remember that \`Sys\` is memory obtained from the OS, including memory already released, so it can be larger than RSS.

Measured on this machine with a program that keeps about 100 MiB of live heap and allocates garbage until the heap is close to the next GC:

| Measurement | After allocating garbage, before the next GC | After a forced GC |
|---|---|---|
| RSS (\`VmRSS\`) | 189.3 MiB | 189.2 MiB |
| \`inuse_space\` total in the heap profile | not collected | 95.2 MB |
| \`/gc/heap/live:bytes\` | 100.2 MiB | 100.2 MiB |
| \`/memory/classes/heap/objects:bytes\` | 185.2 MiB | 100.2 MiB |
| \`/memory/classes/heap/free:bytes\` | 0.1 MiB | 85.2 MiB |
| \`HeapIdle - HeapReleased\` | 0.2 MiB | 85.2 MiB |
| \`Sys\` | 197.3 MiB | 197.0 MiB |

Before the GC, RSS was about 189 MiB while the live heap was 100 MiB, because about 85 MiB of garbage was still on the heap. After the forced GC, the live heap and the profile showed about 100 MB and 95 MB, but RSS stayed at 189 MiB: the freed 85 MiB moved to free heap memory that had not yet been returned to the OS. So an RSS much larger than \`inuse_space\` does not by itself mean a leak. Check whether the difference is garbage waiting for the next GC, free memory not yet scavenged, stacks, or memory outside the Go heap.

### Goroutine leaks are memory leaks

A goroutine that is blocked forever is never collected, and neither is anything it references: its stack, and the buffers, requests or payloads reachable from its local variables. Q1 describes the classic leak patterns, such as a goroutine blocked sending on a channel nobody receives from, and how to find them with the goroutine profile.

Measured on this machine, starting 100,000 goroutines blocked on a channel receive grew goroutine stack memory from 0.3 MiB to 195.9 MiB, about 2 KiB per goroutine, before counting anything those goroutines referenced. If each leaked goroutine holds a large payload, the cost is much higher.

Since **Go 1.27**, the \`goroutineleak\` profile, experimental in Go 1.26, is generally available, including the \`/debug/pprof/goroutineleak\` endpoint. It reports goroutines blocked on concurrency primitives that can never be unblocked, detected through GC reachability. It cannot detect every leak, for example when the primitive is reachable through a global variable.

For large payloads, leaks often come from handlers that start goroutines to process a payload and abandon them on timeout, or from pipelines where a consumer stops reading. Bound concurrency, propagate cancellation with \`context\`, and make sure every goroutine has a way to finish.

### PGO in brief

Profile-guided optimization (PGO) was added as a preview in Go 1.20 and became generally available in **Go 1.21**. The compiler uses a CPU profile from production to optimize hot paths, mainly by inlining more aggressively. The Go blog post on PGO shows that inlining can let escape analysis prove that a value does not escape, which removes heap allocations. The post notes that "effects on allocations are not part of the compiler's PGO implementation at all"; the allocation reduction is a consequence of inlining. PGO is enabled by default when a \`default.pgo\` file is in the main package directory. It is a low-effort improvement for CPU and sometimes allocations, but it does not replace fixing allocation-heavy code found by profiling.

---
## 13. Bridge to your experience: file processing in EduNex and PDF extraction at EDGE

### EduNex: bounded buffering in the extractor

Your public repository \`edunex-backend\` processes uploaded lesson plan files (PDF and DOCX) and extracts their text. The code on \`main\` already applies one of the central ideas of this course, limiting input size, and it also shows where buffering is a deliberate trade-off.

**What the code already does well**

- \`internal/infra/extractor/limits.go\` defines \`DefaultMaxBytes = 10 << 20\`, a 10 MB limit, with a comment that says it is the default for the MVP.
- \`ExtractText\` in \`internal/infra/extractor/extractor.go\` reads the input through \`lr := &io.LimitedReader{R: r, N: maxBytes + 1}\` and then \`io.ReadAll(lr)\`, and returns \`ErrTooLarge\` if \`len(data) > maxBytes\`. The comment says "read up to MaxBytes+1 to detect oversize". This is the max+1 pattern from chapter 7.
- \`ExtractFromStorage\` downloads the file from a signed URL and reads the response body with the same \`io.LimitedReader\` and \`maxBytes + 1\`, with the comment "Read limited data into buffer to protect against OOM/DoS". It rejects larger files with \`ErrTooLarge\`.
- \`extractPDF\` copies the extracted text into a \`bytes.Buffer\` with \`io.Copy(&buf, pr)\`, and \`extractDOCX\` collects text in a \`strings.Builder\`, which avoids repeated string concatenation (chapter 8).

**Trade-offs you could mention**

- **The file is buffered in memory.** \`ExtractText\` reads the whole file into \`data\`, because detecting the type and parsing PDF or DOCX needs the bytes. \`zip.NewReader\`, used for DOCX, needs an \`io.ReaderAt\` and the size. With a 10 MB limit this is bounded, but memory grows with the number of concurrent extractions. A possible improvement is to limit how many extractions run at the same time, for example with a worker pool or a semaphore, which bounds total memory without changing the parsers.
- **The download is read twice.** \`ExtractFromStorage\` reads the download into \`data\`, then calls \`e.ExtractText(ctx, bufReader, contentType)\` with \`bytes.NewReader(data)\`. \`ExtractText\` reads that reader again into its own \`data\` through another \`LimitedReader\`. So the file exists twice in memory for a short time. Passing the already-read bytes to an internal function that skips the second read would avoid that copy. It is a small optimization, worth doing only if profiling shows it matters. It is also a quick fix, so fix it before you mention it in an interview.
- **DOCX content is fully read before parsing.** \`extractDOCX\` reads \`word/document.xml\` with \`io.ReadAll(rc)\` and then creates \`xml.NewDecoder(bytes.NewReader(b))\`. \`xml.NewDecoder\` accepts an \`io.Reader\`, so the decoder could read from \`rc\` directly, with a limit on the decompressed size. That limit matters because a small DOCX is a ZIP archive, and a compressed entry can expand to much more than its stored size. This is a classic **zip bomb**: the 10 MB limit applies to the compressed upload, not to the decompressed \`word/document.xml\`, so a small file can make \`io.ReadAll(rc)\` allocate far more than 10 MB. The fix is to read through a limit before decoding:

\`\`\`go
const maxDecompressed = 50 << 20

lr := &io.LimitedReader{R: rc, N: maxDecompressed + 1} // same limit as io.LimitReader(rc, maxDecompressed+1)
decoder := xml.NewDecoder(lr)
// ... parse tokens ...
if read := maxDecompressed + 1 - lr.N; read > maxDecompressed {
	return nil, ErrTooLarge
}
\`\`\`

\`io.LimitReader\` does not report an error when the limit is reached; it just returns EOF. A truncated XML document then usually fails with a syntax error or \`io.ErrUnexpectedEOF\`, which looks like a corrupted file. So count the bytes actually read and treat more than \`maxDecompressed\` as too large. \`io.LimitedReader\` exposes the remaining count \`N\`, which makes that easy; wrapping the \`LimitReader\` in a counter works too. In a test on this machine, a 121 KB DOCX whose \`word/document.xml\` declared 26.6 MB uncompressed was stopped after reading 1 MiB + 1 bytes with a 1 MiB limit, while a document exactly at the limit was accepted. \`archive/zip\` stops reading an entry past its declared uncompressed size, so checking \`docFile.UncompressedSize64\` before opening is a useful early rejection, but the read limit is what bounds the actual memory. This is a trade-off between simplicity and worst-case memory, and a small change, so fix it before you mention it in an interview.
- **Plain text conversion.** For text files, the code returns \`normalizeText(string(data))\`, which converts the whole buffer to a string and copies it (chapter 8). With a 10 MB limit this is bounded, and it is only worth changing if profiles show it.

Phrase these as trade-offs you noticed when reading the code again, not as incidents. Only describe what the code shows.

### EDGE: memory limits in a Node worker thread

At EDGE Innovation Center (UFAL), as a Full-Stack Developer, you implemented PDF text extraction in a Node worker thread. As Q11 describes, each call creates a worker with a heap limit through \`resourceLimits.maxOldGenerationSizeMb\`, and the worker is terminated when a timeout aborts. That is a different mechanism from Go's, but the goal is similar: contain the memory used by processing a large document, so that one bad document cannot take down the whole process. In Go, the equivalent tools are input size limits, bounded concurrency, and \`GOMEMLIMIT\` as a soft limit for the whole process. You can mention this comparison without going into Node details, and without claiming anything about storage or cloud services.

### DIT/IFAL

You have about 2.5 years of Go experience at DIT/IFAL. If you worked on memory or performance there, use a real example. Do not invent measurements. If you do not have a specific memory story, it is fine to use EduNex as the concrete example.

---

## 14. How to answer Q18 in an interview

When the interviewer asks: *"How would you investigate and reduce excessive memory allocations in a Go service that processes large payloads?"*, aim for a structured answer of about 90 seconds to 2 minutes.

1. **Measure first, and separate the two problems.** Use benchmarks with \`-benchmem\` to measure allocation volume per operation, and heap profiles from tests or from \`net/http/pprof\` in the service. Look at \`alloc_space\` for allocation volume and \`inuse_space\` for retained memory. If memory grows over time, diff two heap profiles with \`-diff_base\`.
2. **Find the allocation sites.** Use \`go tool pprof\` with \`top\`, \`list\` and \`peek\`, and flame graphs in the web UI, to connect allocations to your code.
3. **Reduce buffering of large payloads.** Stream with \`io.Reader\`, \`io.Copy\` and \`json.Decoder\` where the format allows it, and avoid unnecessary copies and \`[]byte\`/\`string\` conversions.
4. **Limit input size and concurrency.** Use \`http.MaxBytesReader\` for request bodies and \`io.LimitedReader\` with max+1 for other readers, and bound concurrent processing of large payloads.
5. **Remove avoidable allocations.** Preallocate slices and maps when the size is known, use \`strings.Builder\` or \`strings.Join\`, and copy small substrings that outlive large strings.
6. **Use \`sync.Pool\` only when measurement justifies it,** and watch for large buffers and sensitive data.
7. **Tune the GC if needed.** \`GOGC\` trades memory for CPU, and \`GOMEMLIMIT\` (Go 1.19) is a soft limit useful in containers, set below the container limit with headroom.
8. **Compare before and after** in latency, allocations and memory use, with benchstat for benchmarks and profiles under the same load.

### Example spoken answer

> "First, I measure, and I separate two problems: allocation volume, which is how much garbage the service produces and how hard the GC has to work, and retained memory, which is what stays alive and decides how much RAM the process needs.
>
> For allocation volume, I write benchmarks for the code that handles the payload and run them with -benchmem, which shows bytes and allocations per operation, and I compare runs with benchstat. For the running service, I take heap profiles, either from benchmarks with -memprofile or from net/http/pprof on an internal admin port. I look at alloc_space to see where most allocations come from, and at inuse_space to see what is retained. If memory keeps growing, I take two heap profiles after a GC and compare them with -diff_base. Then I use top, list and the flame graph to find the lines in my code.
>
> To reduce allocations with large payloads, the first thing I check is buffering. If the code reads the whole payload with io.ReadAll, and the format allows streaming, I process it as a stream with io.Copy or a decoder, which keeps memory proportional to a small buffer instead of the payload. For JSON arrays, I can decode element by element with json.Decoder. I also make sure inputs have a size limit, with MaxBytesReader on the server or a LimitedReader with max plus one, and I bound how many large payloads are processed at the same time.
>
> Then I look for avoidable allocations: preallocating slices and maps when I know the size, using strings.Builder instead of concatenating in a loop, avoiding repeated conversions between string and byte slices, and copying small substrings that are kept from large payloads, because a substring keeps the whole string alive.
>
> I only use sync.Pool if profiling shows allocation pressure from temporary objects. A pool is not a permanent cache, because the GC clears it, and I don't put very large buffers back into it, and I'm careful with sensitive data left in buffers.
>
> If the problem is memory spikes near a container limit, I can set GOMEMLIMIT a bit below the limit, with some headroom, remembering that it's a soft limit.
>
> Finally, I compare before and after in latency, allocations and memory, under the same load, to confirm the change helped."

### Connecting to your experience

You can add: "In EduNex, a Go backend I wrote, the file extractor reads uploaded PDF and DOCX files through a LimitedReader with a maximum of 10 MB plus one byte, and rejects larger files, so the buffered file is bounded. The file has to be buffered because the parsers need the whole content, so if memory became a problem I would first limit how many extractions run at the same time, and avoid reading the downloaded file a second time inside ExtractText." Only say what the code shows.

### Common interviewer traps

- Optimizing before measuring, or measuring only time and not allocations.
- Confusing allocation volume with retained memory, and using \`alloc_space\` to look for a leak.
- Saying \`sync.Pool\` is a cache, or that pooled objects stay until you remove them.
- Assuming \`json.Decoder\` never buffers: it buffers each complete JSON value.
- Benchmarking \`io.Copy(io.Discard, ...)\` and trusting the result.
- Forgetting input limits, so memory depends on what clients send.
- Treating \`GOMEMLIMIT\` as a hard limit, or setting it equal to the container limit without headroom.
- Ignoring goroutine leaks when investigating growing memory.
- Claiming specific production numbers you did not measure.`,
  sources: [
    {
      "title": "A Guide to the Go Garbage Collector (GOGC, memory limit, heap profiles, escape analysis)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/gc-guide",
      "type": "doc"
    },
    {
      "title": "Diagnostics (profiling, pprof, runtime statistics)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/diagnostics",
      "type": "doc"
    },
    {
      "title": "Package runtime/pprof (heap and allocs profiles, WriteHeapProfile)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/runtime/pprof",
      "type": "doc"
    },
    {
      "title": "Package net/http/pprof (endpoints, gc and debug parameters)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net/http/pprof",
      "type": "doc"
    },
    {
      "title": "Profiling Go Programs",
      "author": "Russ Cox (The Go Blog)",
      "url": "https://go.dev/blog/pprof",
      "type": "article"
    },
    {
      "title": "Package runtime (MemStats, ReadMemStats, MemProfileRate, GODEBUG gctrace)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/runtime",
      "type": "doc"
    },
    {
      "title": "Package runtime/metrics",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/runtime/metrics",
      "type": "doc"
    },
    {
      "title": "Package runtime/debug (SetMemoryLimit, SetGCPercent)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/runtime/debug",
      "type": "doc"
    },
    {
      "title": "Package sync (Pool)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/sync",
      "type": "doc"
    },
    {
      "title": "Package testing (B.Loop, B.ReportAllocs)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/testing",
      "type": "doc"
    },
    {
      "title": "benchstat: benchmark statistics and comparison",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/golang.org/x/perf/cmd/benchstat",
      "type": "doc"
    },
    {
      "title": "google/pprof documentation (commands, sample indexes, diffing)",
      "author": "Google",
      "url": "https://github.com/google/pprof/blob/main/doc/README.md",
      "type": "doc"
    },
    {
      "title": "Package io (Copy, ReadAll, LimitedReader, Discard)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/io",
      "type": "doc"
    },
    {
      "title": "Package net/http (MaxBytesReader)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net/http",
      "type": "doc"
    },
    {
      "title": "Package encoding/json (Decoder, Unmarshal)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/encoding/json",
      "type": "doc"
    },
    {
      "title": "Package strings (Builder, Clone)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/strings",
      "type": "doc"
    },
    {
      "title": "Package bytes (Buffer, Clone)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/bytes",
      "type": "doc"
    },
    {
      "title": "Go 1.16 Release Notes (runtime/metrics)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.16",
      "type": "doc"
    },
    {
      "title": "Go 1.19 Release Notes (soft memory limit, GOMEMLIMIT)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.19",
      "type": "doc"
    },
    {
      "title": "Go 1.20 Release Notes (strings.Clone, unsafe.String, PGO preview)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.20",
      "type": "doc"
    },
    {
      "title": "Go 1.21 Release Notes (PGO generally available, clear)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.21",
      "type": "doc"
    },
    {
      "title": "Go 1.24 Release Notes (testing.B.Loop)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.24",
      "type": "doc"
    },
    {
      "title": "Go 1.25 Release Notes (container-aware GOMAXPROCS, stack allocation of slices)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.25",
      "type": "doc"
    },
    {
      "title": "Go 1.26 Release Notes (pprof flame graph default, B.Loop fix, goroutine leak profile experiment)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.26",
      "type": "doc"
    },
    {
      "title": "Go 1.27 Release Notes (encoding/json backed by v2, goroutine leak profile)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.27",
      "type": "doc"
    },
    {
      "title": "Profile-guided optimization in Go",
      "author": "The Go Team (The Go Blog)",
      "url": "https://go.dev/blog/pgo",
      "type": "article"
    },
    {
      "title": "Getting to Go: The Journey of Go's Garbage Collector",
      "author": "Rick Hudson (The Go Blog)",
      "url": "https://go.dev/blog/ismmkeynote",
      "type": "article"
    }
  ],
  videos: [
    {
      "title": "GopherCon 2019: Two Go Programs, Three Different Profiling Techniques - Dave Cheney",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=nok0aYiGiYA",
      "duration": "42:59"
    },
    {
      "title": "GopherCon 2021: Go Profiling and Observability from Scratch - Felix Geisendörfer",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=7hg4T2Qqowk",
      "duration": "43:47"
    },
    {
      "title": "GopherCon 2022: Soft Memory Limit in Go 1.19 - Tarun Pothulapati",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=iy0yzxAtuwY",
      "duration": "7:05"
    },
    {
      "title": "GopherCon UK 2018: Andre Carvalho - Understanding Go's Memory Allocator",
      "channel": "GopherCon UK",
      "url": "https://www.youtube.com/watch?v=3CR4UNMK_Is",
      "duration": "47:15"
    }
  ],
  interviewQuestion: {
    question: "How would you investigate and reduce excessive memory allocations in a Go service that processes large payloads?",
    tips: `- Comece medindo com benchmarks, go test -benchmem e perfis de memória com pprof. Diferencie volume de alocações de memória ainda retida.
- Procure cópias desnecessárias, conversões frequentes entre string e []byte, buffers grandes retidos e carregamento integral de arquivos que poderiam ser processados em streaming.
- Considere pré-alocar slices quando o tamanho esperado é conhecido e impor limites ao tamanho das entradas.
- Use sync.Pool apenas se a medição justificar. Ele não é cache persistente nem garante que um objeto continuará disponível; cuidado com buffers grandes e dados sensíveis reutilizados.
- Compare antes e depois em latência, alocações e consumo de memória. Não otimize só por intuição.`,
  },
  followUps: [
    {
      "question": "What is the difference between allocation volume and retained memory, and how do you measure each?",
      "answerOutline": "Allocation volume is how much memory the program allocates over time, including objects that quickly become garbage. It costs CPU in the allocator and the GC. Retained memory is what is still reachable after a GC, and it decides the memory footprint and reveals leaks. Measure volume with benchmarks and `-benchmem` (B/op and allocs/op) and with `alloc_space`/`alloc_objects` in heap profiles. Measure retention with `inuse_space`/`inuse_objects`, live heap metrics such as `/gc/heap/live:bytes`, and diffs of heap profiles over time. A streaming decoder can allocate more objects in total while retaining much less memory, so the two can move in opposite directions."
    },
    {
      "question": "What do inuse_space, inuse_objects, alloc_space and alloc_objects mean?",
      "answerOutline": "They are the four sample types in a heap profile. `alloc_space` and `alloc_objects` count all bytes and objects allocated since the program started, including those already freed, so they show allocation volume. `inuse_space` and `inuse_objects` count only sampled objects that are still alive, so they show retained memory. The heap profile defaults to `inuse_space`, the allocs profile and `go test -memprofile` default to `alloc_space`, and you switch with `-sample_index` or flags such as `-alloc_space`."
    },
    {
      "question": "Why does a heap profile sometimes not show recent allocations as live or dead?",
      "answerOutline": "The heap profile reports statistics as of the most recently completed GC and leaves out more recent allocations, so that the live view is not skewed by garbage that has not been collected yet. To make the inuse values reflect the current state, force a GC first: `?gc=1` on the HTTP endpoint, or `runtime.GC()` before writing the profile."
    },
    {
      "question": "How do you expose pprof safely?",
      "answerOutline": "Do not register it on the public listener. Run a separate admin server bound to localhost or a private interface, register the pprof handlers on its own mux, and reach it through port forwarding or an internal network. If it must be reachable from elsewhere, put authentication and network policy in front of it. Profiles and `cmdline` reveal internal details, and CPU profiles and traces add overhead while they run."
    },
    {
      "question": "How do you find a memory leak with pprof?",
      "answerOutline": "Confirm that memory grows over time rather than just being high. Take a heap profile with `gc=1`, wait or run the suspected workload, and take another. Compare them with `go tool pprof -inuse_space -diff_base before.pb.gz after.pb.gz`: the stacks with positive growth point to the code that retains memory. Also check the goroutine profile, because leaked goroutines retain their stacks and anything they reference; on Go 1.27 the `goroutineleak` profile can report goroutines that can never be unblocked."
    },
    {
      "question": "How do you read a flame graph?",
      "answerOutline": "Each column is a stack. The width of a box is proportional to the memory attributed to that stack, and boxes are stacked from caller to callee. Wide boxes at the top are where memory is allocated; wide boxes lower down are functions whose callees allocate a lot. Click a box to zoom into that path. Since Go 1.26, the pprof web UI opened with `-http` shows the flame graph by default. Use `top` and `list` for exact numbers per function and line."
    },
    {
      "question": "Is json.Decoder always streaming, and when does it still use memory proportional to the input?",
      "answerOutline": "`json.Decoder` reads from an `io.Reader`, which avoids reading the whole input into a `[]byte` first. But it buffers each complete JSON value before decoding it. A stream of many small values, or a large array decoded element by element with `Token`, `More` and `Decode`, keeps memory proportional to the largest value or element. Decoding one huge object or array as a single value still buffers that whole value."
    },
    {
      "question": "How do you limit the size of a payload?",
      "answerOutline": "On a server, wrap the request body with `http.MaxBytesReader`, which returns a `*http.MaxBytesError` past the limit and can close the connection. For other readers, use `io.LimitedReader` or `io.LimitReader` with max+1 bytes and reject the input if more than max bytes were read, because with a limit of exactly max you cannot tell a truncated input from a complete one of max bytes. Also limit decompressed data, since a small compressed file can expand a lot, and bound how many large payloads are processed concurrently."
    },
    {
      "question": "Why can keeping a small substring cause high memory use?",
      "answerOutline": "Slicing a string or a byte slice does not copy; the result shares the original backing memory. If the small piece is kept, for example in a cache, the whole original stays reachable. Copy the small piece with `strings.Clone` or `bytes.Clone` (Go 1.20) when it will outlive the large value. In a measurement on this machine, keeping 8-byte ids from 100 documents of 1 MiB retained about 105.7 MB as substrings and about 7 KB after cloning."
    },
    {
      "question": "When does sync.Pool help, and what are its risks?",
      "answerOutline": "It helps when many goroutines repeatedly allocate and discard temporary objects of similar size, such as buffers, and profiling shows allocation pressure from them. It is not a persistent cache: any item may be removed at any time, and in the current runtime pooled objects survive about one to two GC cycles while idle, through the victim cache. Risks: a buffer that grew for a huge payload keeps that capacity while pooled, so discard oversized buffers before putting them back; buffers keep their contents after `Reset`, so be careful with sensitive data; and an object must not be used after `Put`."
    },
    {
      "question": "What is the difference between GOGC and GOMEMLIMIT?",
      "answerOutline": "GOGC controls how much the heap can grow relative to the live heap before the next GC: the default 100 allows roughly a doubling, and doubling GOGC roughly doubles heap overhead and halves GC CPU cost. GOMEMLIMIT, added in Go 1.19, is a soft limit on memory managed by the runtime. The GC runs more often to stay under it, even with `GOGC=off`, but it may exceed the limit rather than spend more than about half of CPU in GC. Use GOGC for the usual CPU/memory trade-off and GOMEMLIMIT as a guard against spikes, especially in containers."
    },
    {
      "question": "How would you set GOMEMLIMIT in a container?",
      "answerOutline": "Find the container memory limit and set GOMEMLIMIT below it, leaving about 5 to 10% headroom for memory the Go runtime does not track. The runtime does not read the container memory limit automatically, even though since Go 1.25 it considers the cgroup CPU limit for GOMAXPROCS. Do not set the limit to avoid OOM kills when the live heap is already close to the container limit, because the GC can thrash and slow the service down; reduce memory use or raise the container limit instead. Also bound payload sizes and concurrency so the live heap stays well below the limit."
    },
    {
      "question": "What is the difference between runtime.MemStats and runtime/metrics?",
      "answerOutline": "Both report runtime memory statistics. `runtime.ReadMemStats` fills a struct with fields such as `HeapAlloc`, `TotalAlloc`, `Sys` and `HeapReleased`, and is convenient in tests and quick debugging. `runtime/metrics`, added in Go 1.16, uses stable string names such as `/gc/heap/live:bytes` and `/memory/classes/total:bytes`, includes histograms such as GC pauses, and lets you read only selected metrics. For production monitoring, `runtime/metrics` is usually the better fit."
    },
    {
      "question": "How can goroutine leaks cause memory growth?",
      "answerOutline": "A blocked goroutine is never garbage collected, and it keeps its stack and everything referenced from its local variables alive, including payload buffers. In a measurement on this machine, 100,000 goroutines blocked on a channel grew stack memory from 0.3 MiB to about 196 MiB, before counting referenced data. Look for a growing goroutine count, inspect the goroutine profile, and fix the cause by bounding concurrency and propagating cancellation, as covered in Q1."
    },
    {
      "question": "What does escape analysis tell you, and can you trust \"does not escape\" to mean no allocation?",
      "answerOutline": "`go build -gcflags=-m` reports compiler decisions such as \"moved to heap\" or \"escapes to heap\", which explain why a value is allocated on the heap, for example a returned pointer, a variable captured by a closure, or an integer boxed into an interface. But \"does not escape\" describes the variable, and a slice backing array can still be heap allocated. Since Go 1.25, a non-escaping `make` with a non-constant size uses a 32-byte stack buffer when the requested size fits in it, and otherwise allocates the backing array on the heap. Confirm with `-benchmem`. Escape behavior also changes between Go releases."
    },
    {
      "question": "How do you prove that an optimization actually helped?",
      "answerOutline": "Benchmark the same operation before and after with `-benchmem` and several runs (`-count`), and compare with benchstat, which reports medians and marks differences that are likely noise with `~`. Check sec/op, B/op and allocs/op together. For retained memory, compare `inuse_space` heap profiles and memory metrics under the same load, and check latency percentiles. An optimization that reduces allocations but hurts latency or readability may not be worth it."
    },
    {
      "question": "Why does make([]byte, n) allocate when n=64 but not when n=16?",
      "answerOutline": "If the slice does not escape and `n` is not a constant, the compiler since Go 1.25 reserves a 32-byte buffer on the stack and checks the requested size at run time. With `n=16`, 16 bytes fit in that buffer, so there is no heap allocation. With `n=64`, 64 bytes do not fit, so the backing array is allocated on the heap, even though `go build -gcflags=-m` reports `does not escape` in both cases. The limit is in bytes: `make([]int64, 4)` fits, `make([]int64, 5)` does not. A constant size can be placed on the stack directly. In a benchmark on this machine, `n=16` and `n=32` showed 0 allocs/op, `n=33` showed 1 alloc and 48 B/op, and `n=64` showed 1 alloc and 64 B/op."
    },
    {
      "question": "pprof shows 100 MB in use but RSS is 400 MB. Where is the rest?",
      "answerOutline": "`inuse_space` counts only the sampled live heap. RSS also includes garbage allocated since the last GC, since with `GOGC=100` the heap can grow to about twice the live heap; free heap spans that the scavenger has not yet returned to the OS; fragmentation inside in-use spans; goroutine stacks; runtime metadata; and memory allocated outside the Go heap, such as cgo. Compare with `/memory/classes/...` metrics or with `MemStats`: `HeapInuse`, `HeapIdle - HeapReleased`, `StackSys` and `Sys`, and check the goroutine count. In a measurement on this machine, a program with about 100 MiB live had an RSS of about 189 MiB after a forced GC, because about 85 MiB of freed heap memory had not yet been returned to the OS."
    }
  ],
  exercise: `## Exercise: Measure, find and reduce allocations in a payload processor

Create a small Go module with an HTTP handler that accepts a JSON array of up to 50,000 objects, or generate the payload in a benchmark.

### Part 1: Benchmark allocation volume
1. Write a handler or function that reads the whole body with \`io.ReadAll\` and decodes it with \`json.Unmarshal\` into a slice.
2. Write a streaming version that wraps the body with \`http.MaxBytesReader\`, decodes the array element by element with \`json.Decoder\`, and counts or validates elements without keeping them.
3. Benchmark both with \`-benchmem -count=6\`, and compare with benchstat. Record B/op and allocs/op.

### Part 2: Separate volume from retention
1. Measure live heap growth after each version with \`runtime.GC()\` and \`runtime.ReadMemStats\`, keeping the result of the first version.
2. Collect memory profiles with \`-memprofile\`, and compare \`-alloc_space\` and \`-inuse_space\` with \`go tool pprof -top\`.
3. Explain which version allocates more objects and which retains more memory.

### Part 3: Retention traps and pooling
1. Extract a small substring from each of many large strings, keep the substrings, and measure live heap. Repeat with \`strings.Clone\` and compare.
2. Benchmark a function that uses a new \`bytes.Buffer\` per call and one that uses \`sync.Pool\`. Then put a buffer that grew to several megabytes back into the pool, force one and two GCs, and observe when the memory is released. Add a capacity check before \`Put\`.

### Part 4: Profiles from a server and GC limits
1. Start the service and an admin server on \`localhost:6060\` with pprof handlers. Collect \`/debug/pprof/heap?gc=1\` before and after sending many requests, and compare with \`-diff_base\`.
2. Send a body larger than the limit and check that the handler returns 413.
3. Optional: run a program that keeps a fixed live heap and allocates garbage, with different \`GOGC\` and \`GOMEMLIMIT\` values, and record GC cycles and memory.

### What "done" looks like
- \`gofmt -l .\`, \`go vet ./...\` and \`go test ./...\` pass.
- You have benchstat output comparing the buffered and streaming versions.
- You can show, with profiles, the difference between \`alloc_space\` and \`inuse_space\`.
- The handler rejects payloads above the limit.
- You can explain out loud the difference between allocation volume and retained memory, when \`sync.Pool\` helps, and how \`GOMEMLIMIT\` behaves in a container.`,
  checklist: [
    {
      "id": "c1",
      "label": "Separate allocation volume from retained memory, and choose `alloc_space` or `inuse_space` accordingly"
    },
    {
      "id": "c2",
      "label": "Measure with benchmarks, `-benchmem`, `b.Loop` and benchstat before and after a change"
    },
    {
      "id": "c3",
      "label": "Collect heap profiles from tests or from pprof on a private admin port, and use `top`, `list`, flame graphs and `-diff_base`"
    },
    {
      "id": "c4",
      "label": "Stream large payloads where possible, and limit input size with `MaxBytesReader` or `LimitedReader` with max+1"
    },
    {
      "id": "c5",
      "label": "Preallocate slices and maps when the size is known, use `strings.Builder`, and avoid needless `[]byte`/`string` conversions and substring retention"
    },
    {
      "id": "c6",
      "label": "Use `sync.Pool` only when justified, and avoid pooling huge buffers or sensitive data"
    },
    {
      "id": "c7",
      "label": "Explain GOGC, GOMEMLIMIT and container headroom, and give the spoken answer to Q18 using your own code without inventing numbers"
    }
  ],
  sourceQuestion: 18,
};
