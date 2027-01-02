import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-http-client",
  moduleId: "go-interviews",
  title: "Go HTTP client timeouts and reuse",
  summary: "Reuse Client/Transport, set layered timeouts, propagate context, and drain bodies safely.",
  status: "researched",
  reading: `## 1. The pieces: \`Client\`, \`Transport\`, \`RoundTripper\` and a request

An outgoing HTTP call in Go passes through a few layers, and most interview questions about "configuring an HTTP client" are really about knowing which layer owns which setting.

- **\`http.Client\`** is the high-level object your code calls. It adds policy on top of a single request: following redirects, sending and storing cookies through a \`CookieJar\`, and the overall \`Timeout\`. Its zero value is usable and behaves like \`http.DefaultClient\`.
- **\`http.Transport\`** is the low-level object that actually speaks HTTP. It owns the connection pool, dialing, TLS, proxies, HTTP/2 negotiation and the per-phase timeouts. A \`Client\` whose \`Transport\` field is nil uses \`http.DefaultTransport\`.
- **\`http.RoundTripper\`** is the interface both of them rely on, with a single method: \`RoundTrip(*Request) (*Response, error)\`. \`*http.Transport\` implements it, and so can your own types (chapter 8). The interface contract says a \`RoundTripper\` must return \`err == nil\` whenever it obtained a response, "regardless of the response's HTTP status code", and it must not modify the request except for consuming and closing its body.
- **\`*http.Request\`** carries the method, URL, headers, body and, importantly, a \`context.Context\` that controls the lifetime of the call.

A minimal call looks like this:

\`\`\`go
req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.example.com/v1/users/42", nil)
if err != nil {
	return nil, fmt.Errorf("build request: %w", err)
}
resp, err := client.Do(req)
if err != nil {
	return nil, fmt.Errorf("get user: %w", err)
}
defer resp.Body.Close()
\`\`\`

Two rules from the documentation shape everything that follows:

1. **\`Do\` returns an error only when no usable response was obtained**, for example a DNS failure, a refused connection, a timeout, a canceled context, or a redirect policy that rejected the redirect. The \`Do\` documentation says it plainly: "A non-2xx status code doesn't cause an error." A 404 or a 503 is a successful HTTP exchange that happens to carry a failure status (chapter 7).
2. **If \`err\` is nil, \`resp.Body\` is never nil and the caller must close it.** The \`Client\` and \`Transport\` guarantee a non-nil body even for responses that have no body at all, so \`defer resp.Body.Close()\` is always valid after a nil error (chapter 5).

The package-level helpers \`http.Get\`, \`http.Post\` and \`http.DefaultClient\` are convenient for scripts, but they use a client with **no timeout**, and you cannot configure them. Cloudflare's guide to \`net/http\` timeouts makes the same point about the server side: the defaults are chosen for convenience, not for a service that talks to other machines over a real network. In a service, build your own \`Client\`.

---

## 2. Reuse the client and the transport

### Why reuse matters

The \`Client\` documentation says: "The \`Client.Transport\` typically has internal state (cached TCP connections), so Clients should be reused instead of created as needed. Clients are safe for concurrent use by multiple goroutines." The \`Transport\` documentation says the same: "Transports should be reused instead of created as needed."

The cached state is the pool of **keep-alive connections**. Opening a new connection costs a TCP handshake, and for HTTPS a TLS handshake on top of it, which is at least one extra round trip each and often more. When a response body has been fully read and closed, the transport puts the connection back in the idle pool, and the next request to the same host can reuse it. A new \`Transport\` starts with an empty pool, so creating one per call throws away every connection.

In practice, create one \`http.Client\` per external service (or one shared client with a tuned transport) when the program starts, store it in a struct, and share it. Because clients are safe for concurrent use, handlers and workers can call it from many goroutines at once.

### What \`DefaultTransport\` is configured with

\`http.DefaultTransport\` is not an empty \`Transport\`. In the current standard library it is:

\`\`\`go
var DefaultTransport RoundTripper = &Transport{
	Proxy: ProxyFromEnvironment,
	DialContext: defaultTransportDialContext(&net.Dialer{
		Timeout:   30 * time.Second,
		KeepAlive: 30 * time.Second,
	}),
	ForceAttemptHTTP2:     true,
	MaxIdleConns:          100,
	IdleConnTimeout:       90 * time.Second,
	TLSHandshakeTimeout:   10 * time.Second,
	ExpectContinueTimeout: 1 * time.Second,
}
\`\`\`

And \`DefaultMaxIdleConnsPerHost\` is 2. So the defaults give you a proxy read from \`HTTP_PROXY\`, \`HTTPS_PROXY\` and \`NO_PROXY\`, a 30 second dial timeout, HTTP/2 over TLS, up to 100 idle connections in total, idle connections closed after 90 seconds, a 10 second TLS handshake timeout and a 1 second wait for \`100 Continue\`. There is **no** \`ResponseHeaderTimeout\` and no overall timeout by default.

### The zero-value \`&http.Transport{}\` trap

A common "customization" is to write \`&http.Transport{...}\` and set one or two fields. That transport does **not** inherit anything from \`DefaultTransport\`. It has no proxy from the environment (\`Proxy\` is nil, so \`ProxyFromEnvironment\` is not used), no dial timeout and no dial keepalive (with \`Dial\` and \`DialContext\` nil, it dials with the package \`net\` defaults), no TLS handshake timeout (zero means no timeout), no idle connection timeout (zero means idle connections are never closed for being idle), and no limit on idle connections across hosts (\`MaxIdleConns\` zero means no limit, while \`DefaultTransport\` sets 100). It also has no 1 second \`ExpectContinueTimeout\`.

HTTP/2 is a different story. A truly zero-value \`&http.Transport{}\` **does** negotiate HTTP/2. In the Go 1.27 source, \`Transport.protocols()\` enables HTTP/2 by default and turns it off only when \`ForceAttemptHTTP2\` is false **and** \`TLSClientConfig\`, \`Dial\`, \`DialContext\` or a custom TLS dialer (\`DialTLS\` or \`DialTLSContext\`) is set, or when the \`GODEBUG\` setting \`http2client=0\` is used. Setting \`TLSNextProto\` also takes over the decision. So \`&http.Transport{MaxIdleConnsPerHost: 200}\` still speaks HTTP/2, while \`&http.Transport{TLSClientConfig: cfg}\` or a transport with its own \`DialContext\` falls back to HTTP/1.1 unless \`ForceAttemptHTTP2\` is true. The documentation of \`ForceAttemptHTTP2\`, added in **Go 1.13**, says: "By default, use of any of those fields [a custom \`Dial\`, \`DialTLS\` or \`DialContext\`, or a \`TLSClientConfig\`] conservatively disables HTTP/2." Since **Go 1.24**, setting \`Transport.Protocols\` explicitly also overrides this.

I checked this with an \`httptest\` TLS server that supports HTTP/2. There is a catch: trusting the test certificate normally means putting it in \`TLSClientConfig\`, which is exactly one of the settings that disables HTTP/2. So I trusted it through the system roots instead, by pointing \`SSL_CERT_FILE\` at the test certificate in a subprocess, which leaves the transport untouched:

| Transport | How the test certificate is trusted | Protocol |
|---|---|---|
| \`&http.Transport{}\` | \`SSL_CERT_FILE\` | HTTP/2.0 |
| \`&http.Transport{MaxIdleConnsPerHost: 200}\` | \`SSL_CERT_FILE\` | HTTP/2.0 |
| \`&http.Transport{DialContext: ...}\` | \`SSL_CERT_FILE\` | HTTP/1.1 |
| \`&http.Transport{TLSClientConfig: cfg}\` | \`TLSClientConfig\` | HTTP/1.1 |
| the same, plus \`ForceAttemptHTTP2: true\` | \`TLSClientConfig\` | HTTP/2.0 |
| the same, plus \`Protocols\` with HTTP/1 and HTTP/2 | \`TLSClientConfig\` | HTTP/2.0 |

A trap when you test this yourself: if you trust the test certificate through a custom \`TLSClientConfig\`, you will see HTTP/1.1. That comes from the config, not from the zero value.

The fix, available since **Go 1.13**, is \`Transport.Clone\`, which "returns a deep copy of t's exported fields":

\`\`\`go
func NewExternalClient() *http.Client {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 50
	tr.ResponseHeaderTimeout = 5 * time.Second
	tr.DialContext = (&net.Dialer{
		Timeout:   3 * time.Second,
		KeepAlive: 30 * time.Second,
	}).DialContext

	return &http.Client{
		Transport: tr,
		Timeout:   10 * time.Second,
	}
}
\`\`\`

Because the clone keeps \`ForceAttemptHTTP2: true\`, setting your own \`DialContext\` on it does not turn HTTP/2 off. You keep the proxy, the idle timeout and HTTP/2, and change only what you need.

### \`MaxIdleConnsPerHost = 2\`: connection churn under concurrency

\`MaxIdleConnsPerHost\` limits how many idle connections to one host the pool keeps. When a response finishes and the pool already holds that many idle connections for the host, the connection is closed instead of being kept. The default of 2 is fine for a program that makes a few calls at a time, and bad for a service that makes many concurrent calls to the same dependency.

Here is what happened in a local test: 20 goroutines each made requests to the same \`httptest\` server, three rounds in a row, 60 requests in total.

| \`MaxIdleConnsPerHost\` | TCP connections opened for 60 requests |
|---|---|
| default (2) | 56 |
| 20 | 20 |

With the default, almost every request opened a new connection, because after each burst of 20 concurrent responses only 2 connections could stay idle. With the limit raised to 20, the first burst opened 20 connections and the next two rounds reused them.

Why this hurts in production:

- **Latency.** Every new connection pays for TCP and TLS handshakes again.
- **Ephemeral ports and TIME_WAIT.** The side that closes a TCP connection first keeps its local port in the TIME_WAIT state for a while (often around a minute, depending on the operating system). A client that opens and closes connections quickly can use up its range of ephemeral ports, and new dials then fail with errors such as "cannot assign requested address".
- **Load on the dependency and on middleboxes.** Load balancers and NAT gateways have connection limits too.

The previous topic on concurrency and parallelism (*Concurrency vs parallelism and the GMP scheduler*, chapter 8) mentions this while bounding 200 parallel calls. The rule of thumb is to set \`MaxIdleConnsPerHost\` close to the maximum number of concurrent requests you allow to that host, and to make sure \`MaxIdleConns\` (100 by default, across all hosts) is large enough for the sum.

Related knobs:

- \`MaxConnsPerHost\` (added in **Go 1.11**) limits the total number of connections per host, including dialing, active and idle ones. When the limit is reached, new requests wait for a connection. It is a way to put backpressure on yourself instead of overwhelming a dependency.
- \`IdleConnTimeout\` (added in **Go 1.7**, 90 seconds on \`DefaultTransport\`) closes connections that have been idle for too long. Keep it **shorter** than the idle timeout of the server or load balancer in front of the dependency, so you do not pick up a connection the other side has already closed. Go's transport retries some of those failures automatically (chapter 7), but avoiding them is better.
- \`DisableKeepAlives\` turns reuse off entirely. It is almost never what you want in a service.
- \`CloseIdleConnections\` closes idle connections without interrupting active ones, which is useful during shutdown.

### HTTP/2 changes the arithmetic

\`Transport\` uses HTTP/1.1 for \`http://\` URLs and either HTTP/1.1 or HTTP/2 for \`https://\` URLs, depending on the server and the configuration. With HTTP/2, many requests run at the same time as **streams** on a single connection, so the per-host idle connection limit matters much less: one connection can carry many concurrent requests. The pool limits still matter for HTTP/1.1 dependencies, for plain \`http://\` calls inside a cluster, and when a server limits concurrent streams and the transport has to open more connections. Since **Go 1.24**, \`Transport.Protocols\` is the simple way to choose HTTP/1, HTTP/2 or unencrypted HTTP/2.

### Keep-alive and load balancing

Long-lived connections have a downside when the dependency sits behind a load balancer. A connection is balanced once, when it is opened, and every later request on it goes to the same backend. With HTTP/2 this is stronger, because many concurrent requests share a single connection. Suppose your client keeps connections to a service that runs 3 pods behind a Kubernetes \`Service\`, which balances connections (L4), not requests. If the service scales to 10 pods, the existing connections stay attached to the old pods, and the new pods receive almost no traffic from your client until those connections are closed and reopened.

The \`Transport\` has no option for a maximum connection lifetime. Its fields include \`IdleConnTimeout\`, which only closes connections that have been idle, and \`MaxConnsPerHost\`, but nothing that retires a connection because of its age. The practical options are:

- **An L7 load balancer or proxy** in front of the dependency, such as an ingress or a service mesh sidecar, which can balance each request (or each HTTP/2 stream) instead of each connection.
- **A shorter \`IdleConnTimeout\`**, so connections that go idle are closed sooner and the next request opens a new one, which can land on a new pod. This does little while traffic keeps a connection busy.
- **Recycling connections periodically** by calling \`Transport.CloseIdleConnections\` on a timer. It closes idle connections without interrupting active ones, so over time the client reconnects and gets spread across the new pods. A connection that is busy at that moment is not closed, so this is gradual rather than immediate.

---
## 3. Timeouts: the overall limit and the per-phase limits

A timeout is a promise that a call will not wait forever. Without one, a dependency that accepts connections but never answers can hold your goroutines, connections and memory until the process runs out of them. Cloudflare's timeout guide opens with exactly this warning: timeouts are easy to get wrong, and a mistake can have no consequences for a long time, "until the network glitches and the process hangs".

There are three places to set time limits on a Go client, and they cover different spans of the request.

### The phases of a request

1. **Waiting for a connection.** If no idle connection is available, and \`MaxConnsPerHost\` is reached, the request waits for one.
2. **DNS lookup and TCP dial**, only when a new connection is needed.
3. **TLS handshake**, for HTTPS on a new connection.
4. **Writing the request**, headers and body.
5. **Waiting for the response headers**, which includes the server's processing time.
6. **Reading the response body.**
7. **Redirects**, where the \`Client\` may repeat steps 1 to 6 for the next URL.

### \`http.Client.Timeout\`: one limit for everything

\`Client.Timeout\` "specifies a time limit for requests made by this Client. The timeout includes connection time, any redirects, and reading the response body. The timer remains running after Get, Head, Post, or Do return and will interrupt reading of the Response.Body." A zero value means no timeout.

The last sentence surprises people. \`Do\` returns as soon as the response headers arrive, so a slow body does not delay \`Do\`; it fails later, while you read the body. In a local test, a server sent the headers and a few bytes immediately and the rest of the body 500 ms later. With \`Client.Timeout\` set to 100 ms, \`Do\` returned \`err == nil\` almost immediately, and \`io.ReadAll(resp.Body)\` failed after about 100 ms with:

\`\`\`text
context deadline exceeded (Client.Timeout or context cancellation while reading body)
\`\`\`

So checking only the error from \`Do\` is not enough. Always check errors from reading the body too.

\`Client.Timeout\` is a good safety net, but it is a blunt one: it is the same for every request made with that client, and it cannot tell a slow handshake from a slow body. It is also wrong for streaming responses, because a legitimate long download is cut off when the total time runs out. Cloudflare's guide shows an alternative for streaming: cancel through the request context with a timer that is reset every time data arrives, which gives an **idle** timeout instead of an absolute one.

### Per-phase timeouts on the \`Transport\` and \`Dialer\`

| Setting | Covers | Default on \`DefaultTransport\` |
|---|---|---|
| \`net.Dialer.Timeout\` (through \`Transport.DialContext\`) | Establishing the TCP connection, including DNS resolution done by the dialer | 30 s |
| \`Transport.TLSHandshakeTimeout\` | The TLS handshake | 10 s |
| \`Transport.ResponseHeaderTimeout\` | Waiting for the response headers after the request, including its body, has been fully written. It does not include reading the response body | 0 (no limit) |
| \`Transport.ExpectContinueTimeout\` | Waiting for \`100 Continue\` before sending the body, only for requests with \`Expect: 100-continue\` | 1 s |
| \`Transport.IdleConnTimeout\` | How long an idle pooled connection is kept. It does not limit any request phase | 90 s |
| \`http.Client.Timeout\` | Everything, from getting a connection through redirects to the end of the body | 0 (no limit) |
| Request context deadline | Everything, from getting a connection to the end of the body, per request | none |

In a local test, a server that waited 400 ms before sending headers made a client with \`ResponseHeaderTimeout: 100ms\` fail with \`net/http: timeout awaiting response headers\`. A second server that sent its headers immediately and the rest of the body 300 ms later was read completely with the same client, which confirms that \`ResponseHeaderTimeout\` stops counting once the headers arrive.

Two details about dialing are worth knowing. \`net.Dialer.Timeout\` is a limit for the whole dial, and "when using TCP and dialing a host name with multiple IP addresses, the timeout may be divided between them". And \`DialContext\` replaced the older \`Dial\` field because it lets the transport cancel a dial as soon as it is no longer needed.

### Context deadlines: per-request limits

A context deadline set with \`context.WithTimeout\` or \`context.WithDeadline\` and attached with \`http.NewRequestWithContext\` covers the entire call, including reading the body, just like \`Client.Timeout\`. The difference is that it is **per request** and it is **inherited**: if the incoming request's context already has an earlier deadline, the earlier one wins. That makes context the right tool when different calls to the same service need different limits, or when the outgoing call must fit inside the time left for the incoming request.

### How they combine

All of these limits apply at the same time, and whichever expires first ends the call. A sensible production setup layers them:

- A short **dial timeout** (a few seconds) so an unreachable host fails fast.
- A **TLS handshake timeout** of a few seconds.
- A **\`ResponseHeaderTimeout\`** based on how long the dependency normally takes to start responding.
- A **context deadline per call** that expresses the budget for that operation, including the body.
- Optionally a **\`Client.Timeout\`** as a final ceiling, larger than the per-call deadlines, so a forgotten context cannot hang forever.

\`\`\`go
func fetchUser(ctx context.Context, client *http.Client, id string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.example.com/v1/users/"+url.PathEscape(id), nil)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("get user: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("get user: unexpected status %d", resp.StatusCode)
	}
	body, err := readLimited(resp.Body, 1<<20)
	if err != nil {
		return nil, fmt.Errorf("read user response: %w", err)
	}
	return body, nil
}
\`\`\`

### Choosing values

Base the numbers on the dependency's latency distribution, not on guesses. If the dependency answers in 200 ms at the 99th percentile, a 3 second header timeout is generous and still fails fast. Remember that retries multiply the time: three attempts with a 10 second timeout can hold a caller for more than 30 seconds, so the retry loop needs its own overall budget (chapter 7). And leave room for the caller's own deadline: an outgoing call should time out before the incoming request does, so your service can still return a proper error response.

---

## 4. Cancellation with \`context\` and \`NewRequestWithContext\`

### The request context controls the whole call

\`http.NewRequestWithContext\` was added in **Go 1.13**. Before that, Go 1.7 introduced \`Request.WithContext\` together with the \`context\` package. The documentation says: "For an outgoing client request, the context controls the entire lifetime of a request and its response: obtaining a connection, sending the request, and reading the response headers and body."

That includes reading the body after \`Do\` returns. If the context is canceled while your code is reading \`resp.Body\`, the read fails.

### Propagate the caller's context

In a server, the incoming request already has a context, \`r.Context()\`, which is canceled when the client disconnects. In a worker, the job has a context that is canceled at shutdown. Pass that context to the outgoing call, so that work nobody is waiting for stops:

\`\`\`go
func (s *Service) Profile(w http.ResponseWriter, r *http.Request) {
	user, err := s.users.Fetch(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, user)
}
\`\`\`

If \`Fetch\` builds its request with \`http.NewRequest\` instead of \`http.NewRequestWithContext\`, the request uses \`context.Background()\`, and the outgoing call keeps running even after the browser tab is closed. The same happens with \`http.Get\`.

A local test shows the effect. A server that waited for its request context to be canceled received a request built with a context that was canceled after 50 ms. \`Do\` returned after about 50 ms with \`Get "...": context canceled\`.

### Add a deadline without losing cancellation

Derive the per-call deadline from the caller's context, so both the caller's cancellation and your own limit apply:

\`\`\`go
ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
defer cancel()
\`\`\`

Always call \`cancel\`, usually with \`defer\`. The \`context\` documentation explains that failing to call it leaks the child context and its timer until the parent is canceled, and \`go vet\` checks that the cancel function is used on every path.

### Cancellation reaches the server, sometimes

When the client gives up, the transport closes the connection (HTTP/1.1) or cancels the stream (HTTP/2). The server may notice and cancel its own request context, but it may also finish the work. Cancellation is about freeing **your** resources and stopping work you no longer need; it is not a guarantee that the remote side did nothing. That matters for retries (chapter 7).

### Telling timeouts and cancellations apart

Errors from \`Do\` are wrapped in a \`*url.Error\`, and errors from reading the body are returned directly. Use \`errors.Is\` and \`errors.As\` to classify them:

- \`errors.Is(err, context.Canceled)\`: the context was canceled, for example because the caller disconnected or a sibling task failed.
- \`errors.Is(err, context.DeadlineExceeded)\`: a context deadline, \`Client.Timeout\` or a transport timeout such as \`ResponseHeaderTimeout\` expired. The timeout errors produced by \`net/http\` implement \`Is\` so that they match \`context.DeadlineExceeded\`.
- \`net.Error\` with \`Timeout() == true\`: the error is a timeout. The \`*url.Error\` documentation notes that its \`Timeout\` method reports true if the request timed out.

In local tests, a canceled context produced an error matching \`context.Canceled\`, with \`Timeout()\` false. A context deadline and \`ResponseHeaderTimeout\` both produced errors matching \`context.DeadlineExceeded\`, with \`Timeout()\` true. A body interrupted by \`Client.Timeout\` also matched \`context.DeadlineExceeded\`.

One subtlety from the error topic (*Errors across Go layers*, chapter 5): a \`context.Canceled\` from an outgoing call does not always mean **your** client went away. Your own code may have canceled the context. At the HTTP edge, confirm with \`r.Context().Err() != nil\` before treating it as a client disconnect.

---
## 5. Response bodies: close, drain, and limit

### Always close the body

After a successful \`Do\`, the connection (HTTP/1.1) or the stream (HTTP/2) stays busy until the body is closed. If you return early without closing, for example because the status is not what you expected, the connection cannot be reused and stays open until garbage collection or a timeout cleans it up. The standard pattern closes it right after checking the error:

\`\`\`go
resp, err := client.Do(req)
if err != nil {
	return fmt.Errorf("call billing: %w", err)
}
defer resp.Body.Close()
\`\`\`

Do not touch \`resp.Body\` when \`err != nil\`. On error, \`resp\` is nil, except when \`CheckRedirect\` fails, and in that case the body is already closed. Calling \`resp.Body.Close()\` after a failed \`Do\` panics with a nil pointer dereference.

The **request** body is different: the transport closes it for you, even on errors, possibly asynchronously after \`Do\` returns.

### Draining and connection reuse

For HTTP/1.x, a connection can carry the next request only after the previous response has been read completely. If you close the body before reaching EOF, the transport cannot know where the next response would start, unless it reads the rest itself. The \`Do\` documentation describes the rule: "If the Body is not both read to EOF and closed, the Client's underlying RoundTripper (typically Transport) may not be able to re-use a persistent TCP connection to the server for a subsequent keep-alive request."

**What changed in Go 1.27.** The same paragraph continues: "Note, however, that Transport will automatically try to read a Response Body to EOF asynchronously up to a conservative limit when a Body is closed." The Go 1.27 release notes say that an HTTP/1 \`Response.Body\` "now automatically drains any unread content upon being closed, up to a conservative limit, to allow better connection reuse." In the Go 1.27 source, that limit is 256 KiB and the drain gives up after 50 ms. If the response declares a \`Content-Length\` larger than 256 KiB, the transport does not even try.

I measured this with sequential requests on one client, counting the TCP connections the server accepted:

| Response body size | Close without reading | Read to EOF, then close | Never close |
|---|---|---|---|
| 1 KiB | 1 connection for 5 requests | 1 connection | 5 connections |
| 300 KiB | 5 connections | 1 connection | 5 connections |
| 2 MiB | 5 connections | 1 connection | 5 connections |

So on Go 1.27, closing a small unread body still allows reuse, but closing a large unread body does not, and never closing the body never allows reuse. On earlier versions, closing without reading to EOF did not drain the body. Code that must work across versions, and code that wants predictable reuse for larger bodies, should still drain what it needs and close.

HTTP/2 does not have this problem in the same way: each response is a separate stream, and closing a stream early resets that stream without closing the connection.

### Drain, but only up to a limit

Draining without a limit is dangerous. A broken or malicious server can send gigabytes, and your "cleanup" becomes a denial of service against yourself. Drain only a bounded amount, and accept that the connection will not be reused if the body is larger:

\`\`\`go
const maxDrainBytes = 64 << 10

// drainAndClose reads up to maxDrainBytes of the remaining body so the
// connection can be reused, then closes it. Errors are ignored on purpose:
// the caller is already done with this response.
func drainAndClose(body io.ReadCloser) {
	_, _ = io.Copy(io.Discard, io.LimitReader(body, maxDrainBytes))
	_ = body.Close()
}
\`\`\`

A common pattern is to drain only when you are going to ignore the body, for example after an unexpected status, and to read the body normally when you need it.

On Go 1.27, whether your own drain helps depends on how the response was framed. In the Go 1.27 source, the decision on \`Close\` is \`tryDrain := alive && resp.ContentLength <= maxPostCloseReadBytes\`. It compares the **declared total** \`Content-Length\` with 256 KiB, not the unread remainder. So:

- **If the response has no \`Content-Length\`** (it is sent with chunked transfer encoding), \`ContentLength\` is -1, and -1 is not larger than 256 KiB, so the transport tries to drain. It reads at most 256 KiB plus one byte from wherever your reads stopped, and reuses the connection only if it reaches EOF within that limit and within 50 ms. Here the leftover does count: after you drain 64 KiB of a chunked 300 KiB body, about 236 KiB remain, which fits.
- **If the response declares a \`Content-Length\` larger than 256 KiB**, \`Close\` never drains, no matter how much you already read. Reading 64 KiB or even 200 KiB of a 300 KiB body first does not change that.

I measured this with 5 sequential requests on one client, waiting 20 ms between requests:

| 300 KiB response | Read 0 bytes, then close | Read 64 KiB, then close | Read 200 KiB, then close | \`drainAndClose\` (64 KiB limit) |
|---|---|---|---|---|
| chunked, no \`Content-Length\` (\`ContentLength\` -1) | 5 connections | 1 connection | 1 connection | 1 connection |
| \`Content-Length: 307200\` | 5 connections | 5 connections | 5 connections | 5 connections |

An \`httptest\` handler that writes a 300 KiB body in one \`Write\` without setting \`Content-Length\` sends it chunked, so your own test may show reuse after a partial read and suggest that the two limits always add up. They add up only for responses without a \`Content-Length\`. Either way, the bounded drain is still worth doing: it costs at most 64 KiB, and it lets the automatic drain finish small chunked remainders. For responses with a large declared \`Content-Length\`, reuse requires reading the body to EOF yourself, or accepting a new connection.

The result is also timing-sensitive. In the source, when the body is closed early, the connection's read loop sends on \`eofc\` **before** it calls \`maybeDrainBody\`, and that send is what lets \`Close\` return. The drain then runs in the read loop, and the connection goes back to the idle pool only after the drain reaches EOF. If the next request is sent immediately after \`Close\`, the connection may not be back in the pool yet, and the transport dials a new one. In 10 rounds of 5 requests to a chunked 300 KiB response, reading 64 KiB and closing, sending the next request immediately opened 20 connections in total, while waiting 20 ms between requests opened 10, one per round.

### Limiting what you read

\`io.ReadAll(resp.Body)\` reads until EOF, however large the body is. For responses from another service, set a maximum:

\`\`\`go
var ErrResponseTooLarge = errors.New("response body too large")

// readLimited reads the whole body if it is at most max bytes.
func readLimited(r io.Reader, max int64) ([]byte, error) {
	// Read one extra byte so that a body of exactly max bytes is accepted
	// and a larger one is detected.
	b, err := io.ReadAll(io.LimitReader(r, max+1))
	if err != nil {
		return nil, err
	}
	if int64(len(b)) > max {
		return nil, ErrResponseTooLarge
	}
	return b, nil
}
\`\`\`

The extra byte matters because \`io.LimitReader\` "stops with EOF after n bytes". If you limit to exactly \`max\`, a truncated body and a complete body of \`max\` bytes look the same: both end with EOF and no error. Reading \`max+1\` bytes lets you tell them apart.

\`http.MaxBytesReader\` is **not** the tool for this. Its documentation says it "is similar to io.LimitReader but is intended for limiting the size of incoming request bodies" on a **server**: it needs a \`ResponseWriter\`, returns a \`*MaxBytesError\` past the limit, and can ask the server to close the connection. For client response bodies, use \`io.LimitReader\` or \`io.LimitedReader\`.

For JSON, decode from the limited reader directly:

\`\`\`go
func decodeLimited(r io.Reader, max int64, dst any) error {
	dec := json.NewDecoder(io.LimitReader(r, max))
	if err := dec.Decode(dst); err != nil {
		return fmt.Errorf("decode response: %w", err)
	}
	return nil
}
\`\`\`

Note that \`json.Decoder\` stops after one JSON value, so it does not necessarily read to EOF. Closing the body afterwards lets Go 1.27 drain a small remainder, and for larger remainders the connection may be dropped, which is acceptable.

### Compression

By default, the transport adds \`Accept-Encoding: gzip\` when the request has no \`Accept-Encoding\` header, and transparently decompresses gzip responses. In that case \`resp.Body\` yields decompressed bytes and \`ContentLength\` is -1. A size limit on the decompressed stream is what protects you from a small compressed body that expands enormously.

---

## 6. Status codes are not transport errors

### Check the status yourself

Because \`Do\` returns \`err == nil\` for a 404 or a 500, every client must look at \`resp.StatusCode\`:

\`\`\`go
switch {
case resp.StatusCode == http.StatusOK:
	// decode the body
case resp.StatusCode == http.StatusNotFound:
	return nil, ErrUserNotFound
case resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500:
	return nil, &UpstreamError{Status: resp.StatusCode, Retryable: true}
default:
	return nil, &UpstreamError{Status: resp.StatusCode}
}
\`\`\`

Forgetting this check is a classic bug: the code tries to decode an error page as if it were the expected JSON, and reports a confusing decoding error, or worse, decodes a partial object and continues.

### Translate upstream failures into your own errors

The adapter that talks to the external service is a boundary, just like the repository in the error topic (*Errors across Go layers*, chapter 4). Translate there:

- Transport failures (DNS, connection refused, timeouts) are wrapped with context using \`%w\`, so callers can still detect timeouts with \`errors.Is\`.
- Upstream statuses become errors in your own vocabulary: not found, rate limited, upstream unavailable, invalid upstream response.
- Callers should not have to know HTTP status codes of a third-party API to decide what to do.

\`\`\`go
type UpstreamError struct {
	Service   string
	Status    int
	Retryable bool
}

func (e *UpstreamError) Error() string {
	return fmt.Sprintf("%s: upstream returned status %d", e.Service, e.Status)
}
\`\`\`

### Never pass the upstream body to your clients

Error responses from external services often contain internal hostnames, request IDs of the other system, stack traces or echoed input. Read a limited part of the body for **your logs**, and return your own safe message to your clients. The error topic covers the edge mapping in detail: one mapping function, a consistent error body, and a generic message with a request ID for unexpected failures.

\`\`\`go
if resp.StatusCode >= 400 {
	snippet, _ := readLimited(resp.Body, 4<<10)
	logger.WarnContext(ctx, "upstream error",
		"service", "billing",
		"status", resp.StatusCode,
		"body_snippet", string(snippet),
	)
	return &UpstreamError{Service: "billing", Status: resp.StatusCode, Retryable: resp.StatusCode == 429 || resp.StatusCode >= 500}
}
\`\`\`

Be careful with what you log as well: upstream error bodies can contain personal data or tokens. Log the status and a short snippet, and redact secrets as described in the error topic (chapter 6).

### Which statuses mean what for a client

| Status | Typical meaning for a client | Retry? |
|---|---|---|
| 400, 422 | Your request is invalid | No, fix the request |
| 401, 403 | Authentication or authorization problem | No, unless a token can be refreshed once |
| 404 | Resource does not exist | No |
| 408 | Server timed out waiting for the request | Maybe, if the operation is safe to repeat |
| 409 | Conflict with current state | No, usually |
| 429 | Too many requests (RFC 6585), often with \`Retry-After\` | Yes, later, respecting \`Retry-After\` |
| 500 | Server error | Maybe, only if safe to repeat |
| 502, 503, 504 | Gateway or upstream problem, overload, timeout | Yes, later, if safe to repeat |

---
## 7. Retries: only when safe

### The transport already retries some failures

Before writing your own retry loop, know that \`http.Transport\` retries a request by itself in narrow cases. Its documentation says: "Transport only retries a request upon encountering a network error if the connection has already been used successfully and if the request is idempotent and either has no body or has its Request.GetBody defined." It considers a request idempotent if its method is GET, HEAD, OPTIONS or TRACE, **or** if its header contains an \`Idempotency-Key\` or \`X-Idempotency-Key\` entry. Go 1.8 added the rule that non-idempotent requests can be retried if no bytes were written before a network failure and the request has no body.

I tested this with a small raw HTTP/1.1 server that answers the first request on each connection and closes the connection when it receives a second request on it:

| Second request on a reused connection | Result |
|---|---|
| GET, no body | succeeded, retried automatically on a new connection |
| POST with a \`*bytes.Reader\` body | failed with \`EOF\`, sent once |
| POST with a \`*bytes.Reader\` body and \`Idempotency-Key\` | succeeded, server received the POST twice |
| POST with a wrapped reader (no \`GetBody\`) and \`Idempotency-Key\` | failed with \`EOF\`, sent once |

This automatic retry only covers network failures on reused connections. It never retries based on status codes, and it does not retry a request that timed out. Anything beyond that is your responsibility.

### Idempotency decides whether a retry is safe

RFC 9110 defines a method as **idempotent** if "the intended effect on the server of multiple identical requests with that method is the same as the effect for a single such request". PUT, DELETE and the safe methods (GET, HEAD, OPTIONS, TRACE) are idempotent. POST and PATCH are not, in general.

The RFC also explains why this matters for retries: idempotent methods "are distinguished because the request can be repeated automatically if a communication failure occurs before the client is able to read the server's response." And: "A client SHOULD NOT automatically retry a request with a non-idempotent method unless it has some means to know that the request semantics are actually idempotent, regardless of the method, or some means to detect that the original request was never applied."

The dangerous case is a timeout or a lost connection **after** the request was sent. You do not know whether the server processed it. Retrying a payment POST in that situation can charge twice.

### Idempotency keys for POST

The usual solution for non-idempotent operations is an **idempotency key**: the client generates a unique key for the operation and sends it on every attempt, and the server stores the result for that key and returns the same result if the key is repeated. The \`Idempotency-Key\` header is described in an IETF Internet-Draft (draft-ietf-httpapi-idempotency-key-header), and Go's transport already treats that header as a signal that the request is safe to replay. Use it only when the server actually implements the behavior.

### Which failures to retry

- **Retry**: connection failures, 502, 503, 504, and 429, when the operation is safe to repeat.
- **Do not retry**: 4xx errors caused by the request itself (400, 401, 403, 404, 422), because the same request will fail again.
- **Be careful with timeouts**: a timeout does not tell you whether the server applied the request. Retry only if repeating is safe.
- **Never retry after the context is done**: if the caller gave up, more attempts only waste resources.

### Backoff with jitter

Retrying immediately and repeatedly makes an overloaded dependency worse. Use **exponential backoff**: wait longer after each failure, up to a cap. The AWS Architecture Blog post *Exponential Backoff And Jitter* shows that backoff alone still leaves clients retrying in synchronized waves, and that adding **jitter**, randomness in the delay, spreads the retries out. With "full jitter", the delay is a random value between zero and the current backoff cap. The post concludes that jittered backoff "should be considered a standard approach for remote clients".

### \`Retry-After\`

RFC 9110 says servers send \`Retry-After\` "to indicate how long the user agent ought to wait before making a follow-up request", typically with 503, and RFC 6585 says a 429 response MAY include it. The value is either a number of seconds or an HTTP date. When it is present, wait at least that long, within your overall time budget. Wait only once per retry: use the larger of \`Retry-After\` and the backoff, not one after the other. And if \`Retry-After\` is longer than the time left before the context deadline, give up immediately with a clear error instead of sleeping until the deadline (see the retry loop below).

\`\`\`go
func retryAfter(h http.Header, now time.Time) (time.Duration, bool) {
	v := strings.TrimSpace(h.Get("Retry-After"))
	if v == "" {
		return 0, false
	}
	if secs, err := strconv.Atoi(v); err == nil && secs >= 0 {
		return time.Duration(secs) * time.Second, true
	}
	if t, err := http.ParseTime(v); err == nil {
		if d := t.Sub(now); d > 0 {
			return d, true
		}
		return 0, true
	}
	return 0, false
}
\`\`\`

### Retry budgets

Retries multiply load: if every caller retries twice, a dependency that is struggling receives up to three times the traffic. Limit retries in several ways:

- A small **maximum number of attempts**, often 2 or 3 in total.
- An **overall deadline** for all attempts together, taken from the context.
- A **retry budget** across requests, for example allowing retries to add at most a small percentage of the normal request rate, so a widespread failure does not turn into a retry storm.
- A **circuit breaker** (chapter 11) that stops calling a dependency that keeps failing.

### Replaying the request body: \`GetBody\`

A request body is a stream. After the first attempt, it has been read, and a second attempt would send an empty body unless the body can be recreated. \`Request.GetBody\` is "an optional func to return a new copy of Body". \`NewRequest\` and \`NewRequestWithContext\` set it automatically when the body is a \`*bytes.Buffer\`, \`*bytes.Reader\` or \`*strings.Reader\`, which is why passing \`bytes.NewReader(payload)\` is convenient. For other body types, set it yourself, or rebuild the request for each attempt.

### A retry loop

\`\`\`go
type retryPolicy struct {
	maxAttempts int
	baseDelay   time.Duration
	maxDelay    time.Duration
}

func doWithRetry(ctx context.Context, client *http.Client, newReq func() (*http.Request, error), p retryPolicy) (*http.Response, error) {
	var lastErr error
	// Wait requested by the previous response through Retry-After, if any.
	var serverWait time.Duration
	hasServerWait := false
	for attempt := 0; attempt < p.maxAttempts; attempt++ {
		if attempt > 0 {
			// Wait once: the backoff, or the server's Retry-After if it is longer.
			delay := backoffWithJitter(attempt, p.baseDelay, p.maxDelay)
			if hasServerWait && serverWait > 0 {
				// Only give up early while the context is still alive; if it is already
				// done, the wait below reports the context error.
				if deadline, ok := ctx.Deadline(); ok && ctx.Err() == nil && time.Until(deadline) < serverWait {
					return nil, fmt.Errorf("giving up before attempt %d: Retry-After of %v exceeds the remaining time budget: %w",
						attempt, serverWait, lastErr)
				}
				delay = max(delay, serverWait)
			}
			hasServerWait = false
			if err := sleep(ctx, delay); err != nil {
				return nil, fmt.Errorf("retry aborted: %w", ctx.Err())
			}
		}

		req, err := newReq()
		if err != nil {
			return nil, fmt.Errorf("build request: %w", err)
		}
		resp, err := client.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return nil, fmt.Errorf("request stopped: %w", ctx.Err())
			}
			lastErr = err
			continue
		}
		if !retryableStatus(resp.StatusCode) || attempt == p.maxAttempts-1 {
			return resp, nil
		}

		serverWait, hasServerWait = retryAfter(resp.Header, time.Now())
		lastErr = fmt.Errorf("upstream returned status %d", resp.StatusCode)
		drainAndClose(resp.Body)
	}
	return nil, fmt.Errorf("giving up after %d attempts: %w", p.maxAttempts, lastErr)
}

func retryableStatus(code int) bool {
	return code == http.StatusTooManyRequests ||
		code == http.StatusBadGateway ||
		code == http.StatusServiceUnavailable ||
		code == http.StatusGatewayTimeout
}

func backoffWithJitter(attempt int, base, max time.Duration) time.Duration {
	d := base << (attempt - 1)
	if d > max || d <= 0 {
		d = max
	}
	return time.Duration(rand.Int64N(int64(d) + 1)) // full jitter
}

func sleep(ctx context.Context, d time.Duration) error {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return fmt.Errorf("wait interrupted: %w", ctx.Err())
	case <-timer.C:
		return nil
	}
}
\`\`\`

Between attempts the loop waits only once. It computes the backoff with jitter and, if the previous response carried \`Retry-After\`, uses whichever of the two is longer: \`delay = max(backoff, retryAfter)\`. If the context has a deadline and \`Retry-After\` is longer than the time left, the loop does not sleep until the deadline. It stops right away with an error that says the \`Retry-After\` exceeds the remaining budget and wraps the last upstream status. Without a deadline, a \`Retry-After\` is honored as sent.

In a local test, a server answered 503 with \`Retry-After: 1\` and then 200, with the backoff going up to 700 ms. Over 8 rounds, the largest gap between the two attempts was about 1.00 s, so the loop waited the \`Retry-After\` once and did not add the backoff on top. With \`Retry-After: 3600\` on a 429 and a context deadline of 2 seconds, the loop returned after about 1 ms with \`giving up before attempt 1: Retry-After of 1h0m0s exceeds the remaining time budget: upstream returned status 429\`, after a single request. With \`Retry-After: 1\` and a 5 second deadline, it waited about 1 second and succeeded on the second call.

The caller owns the returned body and must close it. \`newReq\` builds a fresh request, with a fresh body, for every attempt. Use this loop only for operations that are safe to repeat, and note that it retries network errors without distinguishing "connection refused" from "timeout after sending". A stricter version retries timeouts only for idempotent operations.

In a local test, a server answered 503 twice and then 200. The loop returned 200 on the third attempt, and the server counted exactly three requests.

---
## 8. Redirects, TLS and custom \`RoundTripper\`s

### Redirect policy with \`CheckRedirect\`

A \`Client\` follows redirects by default: 301, 302, 303, 307 and 308. If \`CheckRedirect\` is nil, it stops after 10 consecutive requests. \`CheckRedirect\` receives the upcoming request and the requests made so far, and can:

- return nil to follow the redirect;
- return an error to stop, in which case \`Do\` returns the previous response with its body **already closed**, together with the error;
- return \`http.ErrUseLastResponse\` to stop and receive the most recent response with its body **unclosed** and a nil error, which is useful when you want to inspect the redirect yourself.

\`\`\`go
client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
	if len(via) >= 3 {
		return errors.New("stopped after 3 redirects")
	}
	if req.URL.Host != via[0].URL.Host {
		return http.ErrUseLastResponse
	}
	return nil
}
\`\`\`

Two redirect details matter for correctness and security:

- **Bodies on 307 and 308.** A 301, 302 or 303 redirect changes the method to GET (or HEAD) and drops the body. A 307 or 308 keeps the method and body, "provided that the \`Request.GetBody\` function is defined", a rule added in Go 1.8.
- **Sensitive headers.** The \`Client\` forwards headers on redirect, but it drops sensitive headers such as \`Authorization\` and \`Cookie\` when the redirect goes to a domain that is not the same domain or a subdomain of the original one. The documentation notes that this behavior is rather permissive by modern standards, for example sensitive headers are kept on a redirect to a subdomain.

For calls to APIs, following redirects is often unnecessary. Consider \`http.ErrUseLastResponse\` and treating a 3xx as an unexpected response, so a misconfigured or compromised dependency cannot send your client somewhere else.

### TLS: do not disable verification

\`tls.Config.InsecureSkipVerify\` makes the client accept any certificate and any host name. The documentation says that in this mode "TLS is susceptible to machine-in-the-middle attacks unless custom verification is used", and that it should be used only for testing or together with custom verification. Never set it to work around a certificate error in production. Fix the trust problem instead: install the private CA in the trust store, or configure \`tls.Config.RootCAs\` with that CA.

Remember from chapter 2 that setting \`TLSClientConfig\` on a transport disables automatic HTTP/2 unless \`ForceAttemptHTTP2\` is true, which is another reason to start from a clone of \`DefaultTransport\`.

### Custom \`RoundTripper\`: auth, logging and metrics

Cross-cutting behavior for outgoing calls belongs in a \`RoundTripper\` that wraps the real transport, just as middleware wraps handlers on the server. Typical uses are adding an authorization header, adding a request ID, logging, and recording metrics such as duration and status.

The contract says \`RoundTrip\` "should not modify the request". The request may be reused by the caller, and the transport may read it concurrently. Modify a **clone** instead:

\`\`\`go
type authTransport struct {
	token string
	next  http.RoundTripper
}

func (t *authTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	// Clone copies the headers map, so the caller's request is not mutated.
	r2 := req.Clone(req.Context())
	r2.Header.Set("Authorization", "Bearer "+t.token)
	return t.next.RoundTrip(r2)
}

type metricsTransport struct {
	next http.RoundTripper
}

func (t *metricsTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	start := time.Now()
	resp, err := t.next.RoundTrip(req)
	status := 0
	if resp != nil {
		status = resp.StatusCode
	}
	recordUpstreamCall(req.URL.Host, req.Method, status, err, time.Since(start))
	return resp, err
}
\`\`\`

\`Request.Clone\` returns a deep copy with a shallow copy of the body, and copies the header map, so setting a header on the clone does not change the original. Keep the wrapper's own state safe for concurrent use, because a \`RoundTripper\` must be safe for concurrent use by multiple goroutines. The metrics wrapper measures time until the headers arrive, not until the body is fully read; if you need the full duration, wrap the body and record when it is closed.

Compose them when building the client:

\`\`\`go
client := &http.Client{
	Transport: &metricsTransport{
		next: &authTransport{token: token, next: tr},
	},
	Timeout: 10 * time.Second,
}
\`\`\`

Because \`Client.Timeout\` and redirect handling live in the \`Client\`, a wrapper around the transport sees each individual hop.

---

## 9. Observability with \`httptrace\`

When an outgoing call is slow, the total duration does not tell you whether the time went to DNS, the TCP connection, TLS, waiting for the server, or reading the body. The \`net/http/httptrace\` package, added in **Go 1.7**, provides hooks for each stage through \`httptrace.ClientTrace\`. You attach a trace to a context with \`httptrace.WithClientTrace\`, and requests made with that context call the hooks.

\`\`\`go
func traceContext(ctx context.Context, log *slog.Logger) context.Context {
	start := time.Now()
	var connStart, dnsStart time.Time
	trace := &httptrace.ClientTrace{
		DNSStart: func(httptrace.DNSStartInfo) { dnsStart = time.Now() },
		DNSDone: func(httptrace.DNSDoneInfo) {
			log.DebugContext(ctx, "dns done", "duration", time.Since(dnsStart))
		},
		ConnectStart: func(network, addr string) { connStart = time.Now() },
		ConnectDone: func(network, addr string, err error) {
			log.DebugContext(ctx, "connect done", "duration", time.Since(connStart), "err", err)
		},
		GotConn: func(info httptrace.GotConnInfo) {
			log.DebugContext(ctx, "got conn",
				"reused", info.Reused,
				"was_idle", info.WasIdle,
				"idle_time", info.IdleTime,
				"since_start", time.Since(start),
			)
		},
		GotFirstResponseByte: func() {
			log.DebugContext(ctx, "first response byte", "since_start", time.Since(start))
		},
	}
	return httptrace.WithClientTrace(ctx, trace)
}
\`\`\`

The most useful field for this topic is \`GotConnInfo.Reused\`: "whether this connection has been previously used for another HTTP request". If a large share of calls to one dependency report \`Reused: false\`, connections are not being reused, which points to a body that is not closed, a new transport per call, or \`MaxIdleConnsPerHost\` that is too small (chapter 2). \`WasIdle\` and \`IdleTime\` tell you whether the connection came from the idle pool and how long it sat there, which helps diagnose connections closed by the other side.

Other hooks include \`TLSHandshakeStart\` and \`TLSHandshakeDone\` (added in Go 1.8), \`WroteRequest\`, which may be called more than once when the transport retries a request, and \`PutIdleConn\`, which reports whether the connection went back to the idle pool and is called before \`Body.Close\` returns. \`PutIdleConn\` is not used for HTTP/2.

For production metrics, record per dependency: request count by status, error count by kind (timeout, canceled, connection error), latency percentiles, and the reuse ratio from \`GotConn\`. A rising share of timeouts with stable traffic often means the dependency is slow; a rising share of connection errors can mean DNS, network or port exhaustion problems.

---

## 10. Testing clients with \`httptest\`

\`net/http/httptest\` provides \`httptest.NewServer\`, a local HTTP server on a random port, and \`httptest.NewTLSServer\` for HTTPS. Point your client at \`srv.URL\` and control exactly how the fake dependency behaves.

### A slow server for timeouts

\`\`\`go
func TestFetchTimesOut(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-time.After(2 * time.Second):
			io.WriteString(w, "{}")
		case <-r.Context().Done():
			// The client gave up. Returning frees the handler.
		}
	}))
	defer srv.Close()

	client := &http.Client{Timeout: 50 * time.Millisecond}
	_, err := Fetch(context.Background(), client, srv.URL)
	if err == nil {
		t.Fatal("expected a timeout error")
	}
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected deadline exceeded, got %v", err)
	}
}
\`\`\`

The handler waits on \`r.Context().Done()\` as well as the timer, so it returns quickly when the client disconnects and \`srv.Close()\` does not have to wait for the sleep.

### Cancellation

\`\`\`go
func TestFetchStopsWhenContextIsCanceled(t *testing.T) {
	started := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		close(started)
		<-r.Context().Done()
	}))
	defer srv.Close()

	ctx, cancel := context.WithCancel(context.Background())
	go func() {
		<-started
		cancel()
	}()

	_, err := Fetch(ctx, srv.Client(), srv.URL)
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
}
\`\`\`

### Counting connections to test reuse

\`httptest.Server\` exposes the underlying \`http.Server\` in its \`Config\` field when created with \`httptest.NewUnstartedServer\`. \`Config.ConnState\` is called when a connection changes state, and \`http.StateNew\` means a new connection was accepted:

\`\`\`go
func connectionCounter(h http.HandlerFunc) (*httptest.Server, *atomic.Int32) {
	var n atomic.Int32
	srv := httptest.NewUnstartedServer(h)
	srv.Config.ConnState = func(c net.Conn, state http.ConnState) {
		if state == http.StateNew {
			n.Add(1)
		}
	}
	srv.Start()
	return srv, &n
}
\`\`\`

This is how the reuse tables in chapters 2 and 5 were measured.

### What to test

- A 200 response is decoded correctly.
- A 404 becomes your not-found error, and a 500 becomes an upstream error, without leaking the upstream body.
- A slow server triggers the timeout, and the error is recognized as a deadline.
- Canceling the context stops the call.
- Repeated calls reuse connections.
- The retry loop retries 503 and stops after the maximum number of attempts, and does not retry 400.
- The response body is closed, which you can check with a body wrapper in a custom transport, or indirectly through connection counts.

---
## 11. Protecting yourself and the dependency: rate limiting and circuit breakers

Timeouts and retries handle single calls. Two more design tools handle patterns across many calls. They are worth mentioning in an interview as design points, without going deep.

### Rate limiting your own outgoing calls

If a dependency allows a limited number of requests per second, or if you want to avoid overwhelming it, limit your own rate. \`golang.org/x/time/rate\` implements a token bucket limiter: \`rate.NewLimiter(r, b)\` allows events at rate \`r\` per second and bursts of up to \`b\`. \`Wait(ctx)\` blocks until a token is available or the context is done, so it respects cancellation and deadlines.

\`\`\`go
type limitedTransport struct {
	limiter *rate.Limiter
	next    http.RoundTripper
}

func (t *limitedTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	if err := t.limiter.Wait(req.Context()); err != nil {
		return nil, fmt.Errorf("rate limit wait: %w", err)
	}
	return t.next.RoundTrip(req)
}
\`\`\`

\`MaxConnsPerHost\` is a different kind of limit: it caps concurrent connections rather than the request rate.

### Circuit breakers

A circuit breaker watches failures to a dependency. After too many failures in a row, it **opens** and fails calls immediately without contacting the dependency, which protects your service from piling up goroutines waiting on timeouts and gives the dependency time to recover. After a cooldown it lets a few trial calls through (**half-open**), and closes again if they succeed. Combine it with timeouts, because a breaker that counts only errors still needs calls to fail fast, and with a fallback when one exists, such as a cached value.

When you combine a breaker with retries, two rules matter. First, **retry in one layer only**. Retries multiply across layers: if the caller, your service and your HTTP client each retry 3 times, one user request can become 3 × 3 × 3 = 27 calls to a dependency that is already failing, which turns an outage into a retry storm. Put the retries in a single layer, usually the one closest to the dependency, such as the client adapter, and let the layers above receive the error. Second, **put the breaker outside the retry**. The retry loop runs inside one logical call, and the breaker counts that whole call, with all its attempts, as one success or failure. If the breaker were inside the loop, each attempt would be counted separately, and an open breaker would be hit again by the remaining attempts of the same call.

### Bulkheads

Give each dependency its own client, transport settings and concurrency limit, so that a slow dependency can exhaust only its own share of goroutines and connections, not the whole service.

---

## 12. Bridge to your experience: HTTP clients in EduNex

Your public repository \`edunex-backend\` contains several outgoing HTTP clients. They are good material for an interview story, because they already do some things right and show concrete places where the ideas in this course apply. Everything below was checked in the code on \`main\`.

**What the code already does well**

- The storage client in \`internal/infra/storage/supabase.go\` creates one \`&http.Client{Timeout: 30 * time.Second}\` in \`NewClient\` and stores it in the struct, so the client is reused across uploads, deletes and signed URL requests. Each request is built with \`http.NewRequestWithContext\`, so the caller's context is propagated. Response bodies are closed with \`defer\`, and statuses of 400 and above are treated as errors.
- The AI client in \`internal/infra/ai/client.go\` keeps an \`httpClient\` in the struct, builds the request with \`http.NewRequestWithContext\`, and applies a per-call timeout with \`context.WithTimeout(ctx, c.Timeout)\` (30 seconds by default). It checks \`ctx.Err()\` before starting, and after a failed \`Do\` or body read it returns the context error when the context is done. It handles statuses explicitly: 401 and 403 become an authentication error, 429 becomes a rate-limited error, and other statuses become an "unavailable" error.
- The file download in \`internal/infra/extractor/extractor.go\` builds the request with \`http.NewRequestWithContext\`, checks for status 200, and reads the body through an \`io.LimitedReader\` with \`maxBytes + 1\`, then rejects the file if it is larger than the limit. That is exactly the limited-read pattern from chapter 5, with a comment that says it protects against running out of memory.

**What you could say you would improve**

- **Clients created per call.** The download in \`extractor.go\` creates \`client := &http.Client{Timeout: 30 * time.Second}\` inside the function, and \`ValidateTokenViaAPI\` in \`internal/infra/security/jwt.go\` creates \`&http.Client{Timeout: 5 * time.Second}\` on every call. Each new client leaves \`Transport\` nil, so it uses \`DefaultTransport\`, and connections can still be reused through the shared default pool, but a per-call client cannot have its own tuned transport, and it is easy to forget the timeout when the client is built in many places. A client stored in the struct, as the storage client does, is clearer.
- **A request without context.** \`ValidateTokenViaAPI\` uses \`http.NewRequest\`, so the call is not tied to the incoming request's context. If the user disconnects, the call to the auth service continues until its 5 second timeout.
- **Closing the body before checking the error.** In \`ValidateTokenViaAPI\`, the deferred close receives \`resp.Body\` right after \`Do\`, before \`err\` is checked. If \`Do\` fails, \`resp\` is nil and evaluating \`resp.Body\` panics. The close should come after the error check. Fix it before you mention it in an interview: it is a two-minute change, and it is easier to present as something you already corrected.
- **Unbounded reads.** The AI client reads the whole response with \`io.ReadAll(resp.Body)\`, and the storage client reads error bodies with \`io.ReadAll\` without a limit. A limit protects against unexpectedly large responses.
- **Upstream bodies inside errors.** The AI client includes the response body in the error for unexpected statuses (\`body=%s\`), and the storage client includes it too. If such an error message ever reaches an API response, it could leak details from the external service. Keeping the body for logs and returning a safe message is the pattern from chapter 6.
- **Wrapping with \`%v\`.** The AI client wraps failures as \`fmt.Errorf("%w: %v", ErrAIUnavailable, err)\`. The \`%v\` keeps the text but not the cause, so callers cannot use \`errors.Is\` to detect a timeout. Since Go 1.20, \`fmt.Errorf\` accepts more than one \`%w\`, so \`fmt.Errorf("%w: %w", ErrAIUnavailable, err)\` keeps both the sentinel and the cause in the error tree, and \`errors.Is\` can detect either one, including a timeout. This is covered in the error topic (*Errors across Go layers*, chapter 3).

Phrase these as trade-offs and improvements you noticed, not as incidents. Only describe what the code shows.

---

## 13. How to answer Q17 in an interview

When the interviewer asks: *"How would you configure an HTTP client in Go to communicate with an external service, including timeouts, connection reuse, and cancellation?"*, aim for a structured answer of about 90 seconds.

1. **Reuse.** Create one \`http.Client\` per dependency and reuse it, because the transport keeps the pool of keep-alive connections and clients are safe for concurrent use. Start from \`http.DefaultTransport.(*http.Transport).Clone()\` instead of a zero-value transport, and raise \`MaxIdleConnsPerHost\` if you make many concurrent calls to the same host, because the default of 2 causes connection churn.
2. **Timeouts.** Set \`Client.Timeout\` or, better, a per-request context deadline as an overall limit that includes reading the body, and set per-phase limits: dial timeout, \`TLSHandshakeTimeout\` and \`ResponseHeaderTimeout\`.
3. **Cancellation.** Build requests with \`http.NewRequestWithContext\` using the caller's context, and derive per-call deadlines from it with \`context.WithTimeout\` and \`defer cancel()\`.
4. **Bodies.** Always close \`resp.Body\` after a successful \`Do\`, read with a limit, and for HTTP/1.x reuse drain before closing, but only up to a limit. Mention that since Go 1.27 closing drains a small unread remainder automatically.
5. **Statuses and retries.** Remember that \`Do\` does not return an error for 4xx or 5xx, so check \`StatusCode\` and translate upstream failures into your own errors without exposing the upstream body. Retry only when the operation is safe to repeat, with backoff and jitter, respecting \`Retry-After\` and the context.

### Example spoken answer

> "First, I reuse the client. I create one http.Client per external service at startup and share it, because the Transport keeps a pool of keep-alive connections, and clients are safe for concurrent use. If I need custom transport settings, I clone DefaultTransport instead of creating an empty Transport, because an empty one loses the defaults, like the proxy from the environment and the idle timeout. It still negotiates HTTP/2, unless I also set a TLS config or a custom dialer on it. I also look at MaxIdleConnsPerHost. The default is 2, so with many concurrent calls to the same host most connections get closed instead of reused, and that costs latency and can exhaust ephemeral ports. I raise it to match my concurrency.
>
> For timeouts, I don't rely on the defaults, because DefaultClient has no overall timeout. I set a dial timeout, a TLS handshake timeout and a ResponseHeaderTimeout on the transport, and an overall limit that includes reading the body, either Client.Timeout or, preferably, a context deadline per request, because Client.Timeout keeps running after Do returns and interrupts the body read.
>
> For cancellation, I build every request with NewRequestWithContext and pass the caller's context, so if the incoming request is canceled, the outgoing call stops too. When I add a per-call timeout, I derive it from that context with context.WithTimeout and defer cancel.
>
> For the body, I always close resp.Body when Do succeeds, and I read it with a limit, for example io.LimitReader with max plus one byte. For HTTP/1.1 keep-alive, the connection can be reused only if the body is read to the end, so if I don't need the body I drain a limited amount before closing, never an unbounded amount.
>
> Finally, a 4xx or 5xx response is not an error returned by Do, so I check the status code. I translate upstream failures into my own errors and never forward the upstream body to my clients. I retry only when it's safe, for idempotent operations or with an idempotency key, with exponential backoff and jitter, respecting Retry-After, and stopping when the context is done."

### Connecting to your experience

You can add one or two sentences about EduNex: "In EduNex, a Go backend I wrote, the storage client keeps one http.Client with a 30 second timeout and builds requests with NewRequestWithContext, and the file download reads the response through a LimitedReader with a maximum size plus one byte. Looking at it again, I would also store the client used for downloads in the struct instead of creating it per call, pass the request context in the token validation call, and limit how much of an upstream error body ends up in error messages." Only say what the code shows.

### Common interviewer traps

- Saying that \`http.Get\` is fine because it is simple. It uses a client with no timeout.
- Creating \`&http.Transport{}\` and assuming it has the defaults.
- Thinking \`Client.Timeout\` stops when \`Do\` returns. It includes reading the body.
- Checking only the error from \`Do\` and ignoring errors while reading the body.
- Treating a 500 as an error returned by \`Do\`.
- Retrying POST requests on timeout without idempotency.
- Closing the body before checking the error from \`Do\`.
- Setting \`InsecureSkipVerify\` to fix certificate errors.`,
  sources: [
    {
      "title": "Package net/http (Client, Transport, DefaultTransport, RoundTripper, Response.Body, NewRequestWithContext, MaxBytesReader)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net/http",
      "type": "doc"
    },
    {
      "title": "Package net/http/httptrace (ClientTrace, GotConnInfo)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net/http/httptrace",
      "type": "doc"
    },
    {
      "title": "Package net (Dialer timeouts, net.Error)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net",
      "type": "doc"
    },
    {
      "title": "Package context",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/context",
      "type": "doc"
    },
    {
      "title": "Go Concurrency Patterns: Context",
      "author": "Sameer Ajmani (The Go Blog)",
      "url": "https://go.dev/blog/context",
      "type": "article"
    },
    {
      "title": "Package io (LimitReader)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/io",
      "type": "doc"
    },
    {
      "title": "Package crypto/tls (Config.InsecureSkipVerify)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/crypto/tls#Config",
      "type": "doc"
    },
    {
      "title": "The complete guide to Go net/http timeouts",
      "author": "Filippo Valsorda (Cloudflare Blog)",
      "url": "https://blog.cloudflare.com/the-complete-guide-to-golang-net-http-timeouts/",
      "type": "article"
    },
    {
      "title": "So you want to expose Go on the Internet",
      "author": "Filippo Valsorda (Cloudflare Blog)",
      "url": "https://blog.cloudflare.com/exposing-go-on-the-internet/",
      "type": "article"
    },
    {
      "title": "Go 1.7 Release Notes (context in net/http, httptrace, IdleConnTimeout)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.7",
      "type": "doc"
    },
    {
      "title": "Go 1.8 Release Notes (GetBody, 307/308 redirects, TLS handshake tracing)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.8",
      "type": "doc"
    },
    {
      "title": "Go 1.13 Release Notes (NewRequestWithContext, Transport.Clone, ForceAttemptHTTP2)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.13",
      "type": "doc"
    },
    {
      "title": "Go 1.24 Release Notes (Transport.Protocols)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.24",
      "type": "doc"
    },
    {
      "title": "Go 1.27 Release Notes (HTTP/1 response body drained on Close)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.27",
      "type": "doc"
    },
    {
      "title": "RFC 9110: HTTP Semantics (idempotent methods, Retry-After)",
      "author": "IETF",
      "url": "https://www.rfc-editor.org/rfc/rfc9110.html",
      "type": "doc"
    },
    {
      "title": "RFC 6585: Additional HTTP Status Codes (429 Too Many Requests)",
      "author": "IETF",
      "url": "https://www.rfc-editor.org/rfc/rfc6585.html",
      "type": "doc"
    },
    {
      "title": "Exponential Backoff And Jitter",
      "author": "Marc Brooker (AWS Architecture Blog)",
      "url": "https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/",
      "type": "article"
    },
    {
      "title": "Package golang.org/x/time/rate",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/golang.org/x/time/rate",
      "type": "doc"
    },
    {
      "title": "Package net/http/httptest",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net/http/httptest",
      "type": "doc"
    },
    {
      "title": "The Idempotency-Key HTTP Header Field (Internet-Draft)",
      "author": "IETF HTTPAPI Working Group",
      "url": "https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "GopherCon 2022: How I Write HTTP Clients After (almost) 7 Years - Tom Lyons",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=7viRho80PY4",
      "duration": "40:25"
    },
    {
      "title": "GopherCon 2015: HTTP/2: What It Is and How We Implemented It In Go - Brad Fitzpatrick",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=mj-1wscEQO8",
      "duration": "7:10"
    },
    {
      "title": "GopherCon Europe 2021: Samuel Davidson - CTX is Key!",
      "channel": "GopherCon Europe",
      "url": "https://www.youtube.com/watch?v=ZdXDjYsH83M",
      "duration": "29:08"
    }
  ],
  interviewQuestion: {
    question: "How would you configure an HTTP client in Go to communicate with an external service, including timeouts, connection reuse, and cancellation?",
    tips: `- Explique que http.Client e Transport devem ser reutilizados; criar um transporte novo por chamada prejudica o reaproveitamento de conexões.
- Defina limites de tempo compatíveis com a operação. Diferencie prazo total da requisição de limites de conexão, handshake TLS e espera pelos headers.
- Propague context com http.NewRequestWithContext para que o cancelamento da operação também interrompa a chamada externa.
- Feche response.Body e trate a leitura do corpo com limites. Para reutilização de conexão HTTP/1.x, a leitura até EOF e o fechamento importam; não leia uma resposta ilimitada apenas para preservar a conexão.
- Lembre que respostas HTTP 4xx/5xx não são, por si só, erros de transporte retornados por Do. Analise o status e só repita operações quando for seguro.

Note: the fourth tip is still good advice, with one version detail. Since Go 1.27, closing an HTTP/1 response body makes the Transport drain the unread remainder automatically, up to 256 KiB and 50 ms, so closing a small unread body no longer prevents reuse. Larger unread bodies still prevent reuse, and on earlier Go versions closing without reading to EOF did not drain. Draining up to a limit and then closing remains the portable, predictable approach (see chapter 5).`,
  },
  followUps: [
    {
      "question": "Why should http.Client and Transport be reused, and what happens if you create them per request?",
      "answerOutline": "- The Transport keeps a pool of idle keep-alive connections. A new Transport starts with an empty pool, so every call pays for a new TCP connection and, for HTTPS, a TLS handshake.\n- The documentation says clients and transports should be reused instead of created as needed, and that clients are safe for concurrent use by multiple goroutines.\n- Creating a new `http.Client` per call is less harmful if it uses `DefaultTransport`, because the default pool is shared, but it still prevents custom transport settings and makes it easy to forget timeouts. A new Transport per call defeats reuse completely.\n- Create one client per dependency at startup and store it in a struct."
    },
    {
      "question": "What is wrong with `&http.Transport{}`, and how do you customize the default transport?",
      "answerOutline": "- A zero-value Transport does not copy `DefaultTransport`'s settings: no proxy from the environment, no dial timeout, no TLS handshake timeout, no 90 second idle timeout, and no automatic HTTP/2 when a custom dialer or TLS config is set.\n- Use `http.DefaultTransport.(*http.Transport).Clone()`, available since Go 1.13, and change only the fields you need. The clone keeps `ForceAttemptHTTP2: true`."
    },
    {
      "question": "Why can the default MaxIdleConnsPerHost cause problems under load?",
      "answerOutline": "- `DefaultMaxIdleConnsPerHost` is 2. After concurrent requests to the same host finish, only 2 connections stay idle, and the others are closed.\n- In a local test, 60 requests with 20 concurrent goroutines opened 56 connections with the default and 20 connections with `MaxIdleConnsPerHost` set to 20.\n- Connection churn adds latency from repeated handshakes and can exhaust ephemeral ports, because the side that closes first keeps ports in TIME_WAIT.\n- Set it close to the maximum concurrency you allow to that host. With HTTP/2, many requests share one connection, so this matters less."
    },
    {
      "question": "What is the difference between Client.Timeout, a context deadline, and the Transport timeouts?",
      "answerOutline": "- `Client.Timeout` is one limit for the whole exchange: getting a connection, redirects, and reading the response body. It keeps running after `Do` returns and interrupts body reads.\n- A context deadline also covers the whole call including the body, but it is per request and inherits earlier deadlines and cancellations from the caller.\n- Transport timeouts cover single phases: `net.Dialer.Timeout` for the TCP dial, `TLSHandshakeTimeout` for the handshake, `ResponseHeaderTimeout` for waiting for response headers after the request is written, and `ExpectContinueTimeout` for `100 Continue`.\n- `IdleConnTimeout` does not limit a request; it closes idle pooled connections.\n- They all apply together, and the first one to expire ends the call."
    },
    {
      "question": "Does Client.Timeout stop when Do returns?",
      "answerOutline": "- No. `Do` returns when the response headers arrive. The timer keeps running, and if it expires while you read `resp.Body`, the read fails with an error such as `context deadline exceeded (Client.Timeout or context cancellation while reading body)`.\n- Always check errors from reading the body, not only the error from `Do`."
    },
    {
      "question": "How do you cancel an outgoing request, and how do you detect timeouts in the returned error?",
      "answerOutline": "- Build the request with `http.NewRequestWithContext` and pass the caller's context. The context controls the whole call, including reading the body.\n- Derive per-call deadlines with `context.WithTimeout(ctx, d)` and always `defer cancel()`.\n- Use `errors.Is(err, context.Canceled)` for cancellation and `errors.Is(err, context.DeadlineExceeded)` for deadlines, `Client.Timeout` and transport timeouts. A `net.Error` whose `Timeout()` method returns true is a timeout.\n- Wrap with `%w`, not `%v`, so these checks still work higher up."
    },
    {
      "question": "Do you have to read the response body to EOF before closing it?",
      "answerOutline": "- For HTTP/1.x keep-alive, the connection can be reused only after the response is fully read. Not closing the body prevents reuse on every version.\n- Since Go 1.27, `Close` drains the unread remainder automatically, up to 256 KiB and 50 ms. In a local test, closing a 1 KiB unread body kept one connection for 5 requests, while closing a 300 KiB unread body opened 5 connections.\n- If you do not need the body, drain up to a limit and then close. Do not drain an unbounded body just to keep the connection.\n- On HTTP/2, closing a stream early does not close the connection."
    },
    {
      "question": "How do you limit the size of a response body?",
      "answerOutline": "- Use `io.LimitReader(resp.Body, max+1)` with `io.ReadAll`, and return an error if more than `max` bytes were read. The extra byte is needed because `LimitReader` returns EOF after n bytes, so a truncated body looks complete.\n- `http.MaxBytesReader` is meant for incoming request bodies on a server, not for client responses.\n- Apply the limit to the decompressed stream, because the transport decompresses gzip responses automatically."
    },
    {
      "question": "Do 4xx and 5xx responses make Do return an error?",
      "answerOutline": "- No. `Do` returns an error only when no response was obtained, or when client policy such as `CheckRedirect` fails. A non-2xx status is a normal response.\n- Check `resp.StatusCode`, and close the body on every path after a successful `Do`.\n- Translate upstream statuses into your own errors in the adapter, and never forward the upstream body to your clients. Log a limited snippet if needed."
    },
    {
      "question": "When is it safe to retry a request?",
      "answerOutline": "- When repeating it has the same intended effect: idempotent methods such as GET, HEAD, PUT and DELETE, or POST with an idempotency key that the server honors. RFC 9110 says a client should not automatically retry a non-idempotent method unless it knows the request is actually idempotent or that the original was never applied.\n- A timeout does not tell you whether the server processed the request.\n- Retry transient failures such as connection errors, 502, 503, 504 and 429. Do not retry 400, 401, 403, 404 or 422.\n- Use exponential backoff with jitter, respect `Retry-After`, limit attempts and total time, stop when the context is done, and consider a retry budget or circuit breaker."
    },
    {
      "question": "Does Go retry requests automatically?",
      "answerOutline": "- Yes, in narrow cases. The Transport retries a network error only if the connection had already been used successfully and the request is idempotent and has no body or has `GetBody` defined. Requests with an `Idempotency-Key` or `X-Idempotency-Key` header are treated as idempotent.\n- It never retries based on status codes.\n- In a local test, a GET was retried after the server closed a reused connection; a POST was retried only with `Idempotency-Key` and a body that `NewRequest` gave a `GetBody`."
    },
    {
      "question": "Why does a retried POST sometimes send an empty body, and what is GetBody for?",
      "answerOutline": "- The request body is a stream that is consumed on the first attempt. `Request.GetBody` returns a fresh copy of the body for redirects and retries.\n- `NewRequest` and `NewRequestWithContext` set `GetBody` automatically for `*bytes.Buffer`, `*bytes.Reader` and `*strings.Reader`.\n- In your own retry loop, build a new request with a new body for each attempt."
    },
    {
      "question": "What does a custom RoundTripper let you do, and what must it not do?",
      "answerOutline": "- It wraps the transport to add cross-cutting behavior such as auth headers, request IDs, logging and metrics, like middleware for outgoing calls.\n- `RoundTrip` must not modify the request, except for consuming its body. Clone it with `req.Clone(req.Context())` and modify the clone.\n- It must be safe for concurrent use, return `err == nil` whenever it got a response, and return the response body for the caller to close."
    },
    {
      "question": "How would you find out why calls to a dependency are slow or not reusing connections?",
      "answerOutline": "- Use `net/http/httptrace`: DNS, connect, TLS and first-byte hooks show where time goes.\n- `GotConnInfo.Reused` shows whether the connection was used before. A low reuse ratio points to unclosed bodies, transports created per call, or a small `MaxIdleConnsPerHost`.\n- Record latency percentiles, errors by kind, and status codes per dependency, and test timeout and cancellation behavior with `httptest.Server`."
    },
    {
      "question": "You scaled the downstream service but the new pods get almost no traffic from your Go client. Why?",
      "answerOutline": "- Keep-alive connections are balanced once, when they are opened. A Kubernetes `Service` balances connections (L4), so each connection stays with the pod it first reached, and later requests on it keep going there.\n- With HTTP/2 the effect is stronger, because many concurrent requests share one connection.\n- After scaling from 3 to 10 pods, the existing connections stay attached to the old pods, and the new pods get little traffic from this client until those connections close.\n- Go's `Transport` has no maximum connection lifetime. Options: an L7 load balancer or proxy that balances per request or per stream, a shorter `IdleConnTimeout`, or periodically calling `CloseIdleConnections` so idle connections are reopened and can reach the new pods (chapter 2)."
    },
    {
      "question": "If every layer retries 3 times, what happens during an outage?",
      "answerOutline": "- Retries multiply: 3 attempts in each of 3 layers means up to 27 calls to the dependency for one original request, which adds load exactly when the dependency is struggling.\n- Retry in one layer only, usually the one closest to the dependency, and let upper layers handle the error.\n- Combine retries with backoff and jitter, an overall deadline and a retry budget.\n- Put a circuit breaker outside the retry loop, so it counts each logical call once and stops calls while the dependency is down (chapter 11)."
    }
  ],
  exercise: `## Exercise: Build a resilient client for an external service and prove its behavior

Create a small Go module with a client package that calls a fake external "users" service, and tests that use \`httptest\`.

### Part 1: A configured, reusable client
1. Write \`NewUsersClient(baseURL string) *UsersClient\` that clones \`http.DefaultTransport\`, sets \`MaxIdleConnsPerHost\` to 20, a dial timeout of 3 seconds, \`TLSHandshakeTimeout\` of 3 seconds and \`ResponseHeaderTimeout\` of 5 seconds, and sets \`Client.Timeout\` to 10 seconds as a ceiling.
2. Write \`GetUser(ctx context.Context, id string)\` that derives a 3 second deadline from \`ctx\`, builds the request with \`http.NewRequestWithContext\`, closes the body after checking the error, reads at most 1 MiB with the \`max+1\` pattern, and maps 404 to a not-found error and other 4xx/5xx statuses to an upstream error that does not contain the upstream body.

### Part 2: Prove timeouts, cancellation and limits
1. Start an \`httptest.Server\` that waits on \`r.Context().Done()\` and assert that a canceled context makes \`GetUser\` return an error matching \`context.Canceled\`.
2. Make the server send headers and then delay the body. With a short \`Client.Timeout\`, assert that \`Do\` succeeds and reading the body fails with a deadline error.
3. Make the server delay its headers and assert that \`ResponseHeaderTimeout\` fails the call.
4. Serve a body larger than the limit and assert that \`GetUser\` returns your "too large" error.

### Part 3: Prove connection reuse
1. Use \`httptest.NewUnstartedServer\` and \`Config.ConnState\` to count new connections.
2. Make 5 sequential requests that drain and close the body, and assert that only one connection was used.
3. Repeat with bodies that are never closed, and with large bodies that are closed without reading, and compare the counts.
4. Run 20 concurrent requests in several rounds with the default \`MaxIdleConnsPerHost\` and with 20, and compare.

### Part 4: Retries
1. Implement a retry loop for GET requests with a maximum of 3 attempts, exponential backoff with full jitter, \`Retry-After\` support, and a stop when the context is done.
2. Make the server return 503 twice and then 200, and assert that the call succeeds after 3 requests. Make it return 400 and assert that it is called once.
3. Optional: add an \`httptrace.ClientTrace\` that logs \`GotConnInfo.Reused\`, and observe reuse across calls.

### What "done" looks like
- \`gofmt -l .\`, \`go vet ./...\` and \`go test -race ./...\` pass.
- The client is created once and reused, and every request carries the caller's context.
- Timeouts, cancellation, size limits, status mapping and retries are covered by tests.
- You can explain out loud why \`Client.Timeout\` includes the body, why the default of 2 idle connections per host causes churn, and when a retry is safe.`,
  checklist: [
    {
      "id": "c1",
      "label": "Reuse one `http.Client` and Transport per dependency, clone `DefaultTransport` to customize it, and size `MaxIdleConnsPerHost` for your concurrency"
    },
    {
      "id": "c2",
      "label": "Combine `Client.Timeout` or a context deadline with dial, TLS handshake and response header timeouts, and remember that the overall limits include reading the body"
    },
    {
      "id": "c3",
      "label": "Propagate the caller's context with `http.NewRequestWithContext`, and detect cancellation and timeouts with `errors.Is`"
    },
    {
      "id": "c4",
      "label": "Close every response body, drain only up to a limit, and limit reads with `io.LimitReader` using `max+1`"
    },
    {
      "id": "c5",
      "label": "Treat 4xx/5xx as statuses, map them to your own errors, and never expose upstream bodies to your clients"
    },
    {
      "id": "c6",
      "label": "Retry only safe operations, with backoff and jitter, `Retry-After`, a fresh body through `GetBody`, and respect for the context"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q17 and connect it to the HTTP clients in your own Go code without inventing details"
    }
  ],
  sourceQuestion: 17,
};
