import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-errors-across-layers",
  moduleId: "go-interviews",
  title: "Errors across Go layers",
  summary: "Wrap with %w, inspect with errors.Is/As, and map to HTTP only at the edge.",
  status: "researched",
  reading: `## 1. Errors are values: the \`error\` interface

Go does not have exceptions. The Go FAQ explains the reasoning: coupling errors to a \`try/catch/finally\` control structure tends to produce convoluted code, and it encourages programmers to treat ordinary failures, such as a file that cannot be opened, as exceptional. Instead, Go reports failure with an ordinary return value, and it reserves \`panic\` for truly exceptional conditions (chapter 8).

The built-in \`error\` type is an interface with a single method:

\`\`\`go
type error interface {
	Error() string
}
\`\`\`

Any type with an \`Error() string\` method is an error. That one sentence has two consequences that shape everything else in this course:

1. **An error is a value.** You can store it, pass it, wrap it in a struct, compare it, and build helper types that collect errors. Rob Pike's post *Errors are values* makes this point with \`errWriter\`, a small wrapper that remembers the first write error so a sequence of writes can be checked once at the end instead of after every call.
2. **An error can carry any data its type wants.** The string from \`Error()\` is only the human-readable summary. A struct can also hold a file path, a field name, a status code from an upstream service, or the lower-level error that caused it.

### The simplest errors

\`errors.New\` returns a pointer to an unexported struct that holds just a message. \`fmt.Errorf\` formats a message the same way, unless you use the \`%w\` verb (chapter 2).

\`\`\`go
var ErrNotFound = errors.New("user not found")

err := fmt.Errorf("user %q (id %d) not found", "bimmler", 17)
\`\`\`

Each call to \`errors.New\` returns a **distinct** value, even when the text is identical. That is why you compare against a package-level variable (a *sentinel*, chapter 3) and never against a freshly created \`errors.New("user not found")\`.

### Errors should describe themselves

Andrew Gerrand's *Error handling and Go* points out that it is the error's job to summarize its context. \`os.Open\` does not return just "permission denied"; it returns something like \`open /etc/passwd: permission denied\`, because the standard library wraps the operating system error in an \`*os.PathError\`:

\`\`\`go
type PathError struct {
	Op   string // "open", "unlink", and so on
	Path string // the file path
	Err  error  // the underlying error
}
\`\`\`

A caller that only prints the error gets a useful message. A caller that needs details can look at the fields. This "an error that contains another error, plus context" shape is the ancestor of error wrapping.

### Style rules for error strings

The Go Code Review Comments say error strings should **not be capitalized** (unless they start with a proper noun or acronym) and should **not end with punctuation**, because they are usually printed after other context: \`load config: open config.yaml: permission denied\` reads badly if each piece starts with a capital letter. The same page exempts log messages, which are line-oriented. Effective Go adds that, when feasible, an error string should identify its origin, for example with a package prefix such as \`image: unknown format\`.

### Why this matters across layers

In a layered service, an error is born somewhere low, often in a database driver or an HTTP client, and travels up through a repository, a service (use case) and finally an HTTP handler. At each step you have three decisions to make:

- **Add context?** What was this layer trying to do when the failure happened?
- **Keep the cause inspectable?** Should code above be able to recognize the original error?
- **Translate?** Should this layer replace a lower-level error with one that belongs to its own vocabulary?

The rest of the course is about making those decisions deliberately, so that the log at the top tells an engineer exactly what happened, while the API client only sees a safe, consistent response.

---

## 2. Adding context: \`fmt.Errorf\`, \`%w\` versus \`%v\`, and when not to wrap

### The problem with returning errors unchanged

Dave Cheney's 2016 article *Don't just check errors, handle them gracefully* shows a function that returns the error from its callee untouched:

\`\`\`go
func AuthenticateRequest(r *Request) error {
	err := authenticate(r.User)
	if err != nil {
		return err
	}
	return nil
}
\`\`\`

If every layer does this, the message that finally reaches the log might be just \`no such file or directory\`. Nothing says which file, which operation, or which part of the request was being processed. Before Go 1.13, the usual fix was to add text:

\`\`\`go
return fmt.Errorf("authenticate %s: %v", r.User, err)
\`\`\`

That produced a readable message, but it **destroyed the original error**. The new error was a plain string. Any type information, and any sentinel identity, was gone, so callers that wanted to react to the specific failure had to compare error strings, which Cheney calls a code smell: the \`Error()\` text is for humans, not for program logic.

### Wrapping with \`%w\` (Go 1.13)

Go 1.13 added a convention and the tools to use it. An error that contains another error may implement:

\`\`\`go
Unwrap() error
\`\`\`

If \`e1.Unwrap()\` returns \`e2\`, we say that \`e1\` **wraps** \`e2\`. Repeated unwrapping produces the **error chain**. Since Go 1.20 an error can also implement \`Unwrap() []error\` and wrap several errors at once, which turns the chain into a tree (chapter 3).

\`fmt.Errorf\` gained the \`%w\` verb. It formats exactly like \`%v\`, but the returned error implements \`Unwrap\` and returns the operand, which must be an error:

\`\`\`go
func (s *UserService) GetUser(ctx context.Context, id string) (*User, error) {
	u, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("get user %s: %w", id, err)
	}
	return u, nil
}
\`\`\`

Now the message reads \`get user 42: find user 42: ...\`, and code can still look through the chain with \`errors.Is\` and \`errors.As\`.

A custom error type can join the chain by implementing \`Unwrap\` itself:

\`\`\`go
type QueryError struct {
	Query string
	Err   error
}

func (e *QueryError) Error() string { return e.Query + ": " + e.Err.Error() }
func (e *QueryError) Unwrap() error { return e.Err }
\`\`\`

### When to wrap and when not to

The Go 1.13 blog post gives the rule in one line: **wrap an error to expose it to callers; do not wrap when doing so would expose implementation details.**

The key insight is that wrapping and not wrapping produce the **same text**. A person reading the log sees the same information either way. The difference is what **programs** can do:

- With \`%w\`, callers can detect the wrapped error with \`errors.Is\` or \`errors.As\`.
- With \`%v\`, callers only see the text. The underlying error is not part of your API.

The post's example is a \`LookupUser\` function that uses \`database/sql\`. If it returns \`fmt.Errorf("accessing db: %w", err)\` and the query found nothing, a caller can write \`errors.Is(err, sql.ErrNoRows)\`. From then on, the function must keep returning \`sql.ErrNoRows\` in that case, even if the team later switches to another database library, or it breaks its callers. **Wrapping an error makes that error part of your API.**

So in a layered application:

| Situation | Choice | Why |
|---|---|---|
| Inside one layer, adding context to an error the layer already owns | \`%w\` | Callers of this layer are meant to recognize its errors |
| A repository turns a driver error into a domain error | Translate (chapter 4) | The driver error is an implementation detail of the repository |
| A public package hides how it does its work | \`%v\`, or wrap your own sentinel | Avoid committing to internal error types |
| You want callers to use \`errors.Is\` instead of \`==\` | Return \`fmt.Errorf("%w", ErrX)\` | The 1.13 post recommends wrapping your own sentinel so callers cannot depend on the exact value |

That last row surprises people. The post suggests that a function documented to return an error wrapping a sentinel should return \`fmt.Errorf("%w", ErrPermission)\` rather than \`ErrPermission\` directly, so that callers are forced to use \`errors.Is\` and you stay free to add context later.

### Writing good context

- Describe **what the current layer was doing**, not what the lower layer already said: \`get user %s\`, \`commit transaction\`, \`decode request body\`.
- Include identifiers that help debugging (an entity ID, a job ID), but **never secrets**: no passwords, tokens, full connection strings or session cookies. Remember that the error text will end up in logs.
- Keep the chain readable. A chain like \`handle request: get user: find user: query: ...\` is fine; repeating the same phrase at every level is noise.

### Checking wrapped errors: \`errors.Is\` and \`errors.As\`

Go 1.13 also added two functions that walk the chain:

- \`errors.Is(err, target)\` reports whether any error in the chain **matches** \`target\`. By default a match means the two are equal, so it replaces \`err == target\` and keeps working when the error has been wrapped.
- \`errors.As(err, &target)\` finds the first error in the chain that can be assigned to the type of \`target\`, stores it in \`target\`, and returns true. It replaces a type assertion such as \`err.(*ValidationError)\`.

\`\`\`go
if errors.Is(err, ErrNotFound) {
	// err is ErrNotFound, or wraps it
}

var verr *ValidationError
if errors.As(err, &verr) {
	// verr.Field tells you which field failed
}
\`\`\`

\`errors.As\` panics if \`target\` is not a non-nil pointer to a type that implements \`error\` (or to an interface type). The classic mistake is passing a nil pointer of the wrong shape or forgetting the \`&\`.

**Go 1.26** added \`errors.AsType\`, a generic version of \`As\` that returns the match instead of writing through a pointer. The release notes describe it as type-safe, faster and usually easier to use, and the \`errors\` package docs now suggest preferring it for most uses:

\`\`\`go
if verr, ok := errors.AsType[*ValidationError](err); ok {
	fmt.Println(verr.Field)
}
\`\`\`

\`errors.As\` is not deprecated; most existing code uses it, and interviewers will expect you to know it.

---
## 3. Sentinel errors, custom error types, and the error tree

### Sentinel errors

A **sentinel error** is a package-level variable that stands for one specific condition:

\`\`\`go
var (
	ErrNotFound      = errors.New("user not found")
	ErrEmailTaken    = errors.New("email already in use")
	ErrInvalidCreds  = errors.New("invalid credentials")
)
\`\`\`

The standard library uses them widely: \`io.EOF\`, \`sql.ErrNoRows\`, \`fs.ErrNotExist\`, \`context.Canceled\`. They are simple and cheap, and they work well when the caller only needs to know *which* condition happened.

Their costs, which Cheney discusses at length:

- Before wrapping existed, adding context broke \`err == ErrNotFound\`. With \`%w\` and \`errors.Is\`, this problem is solved, so always check sentinels with \`errors.Is\`.
- A sentinel is part of your public API. Once callers check for it, you must keep returning it.
- Checking a sentinel from another package creates an import dependency on that package.

Cheney's 2016 advice was to avoid sentinel errors. That advice predates Go 1.13, and in practice sentinels checked with \`errors.Is\` are idiomatic for domain conditions such as "not found". The useful part of his warning survives: do not export more sentinels than callers really need, and do not make callers import infrastructure packages just to understand your errors.

### Custom error types

Use a custom type when the caller needs **structured data** about the failure, not just its identity:

\`\`\`go
type ValidationError struct {
	Field  string
	Reason string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("validation failed: %s %s", e.Field, e.Reason)
}
\`\`\`

The HTTP edge can use \`errors.As\` to pull out \`Field\` and \`Reason\` and build a helpful 400 response. Other common custom types carry a retry hint, an upstream status code, or a list of field problems.

Whether the method has a pointer or value receiver matters for \`errors.As\`: if \`Error()\` is defined on \`*ValidationError\`, then \`ValidationError\` values are not errors, and the target must be \`*ValidationError\`.

### Custom matching with \`Is\` and \`As\` methods

An error type can customize how it matches:

- \`Is(target error) bool\` lets an error say it matches a target even if it is not equal to it. The standard library uses this so that \`errors.Is(err, fs.ErrPermission)\` is true for permission errors coming from the operating system, even though the concrete value is a \`syscall.Errno\`.
- \`As(target any) bool\` lets an error present itself as a different type.

The \`errors\` docs say an \`Is\` method should only compare the error and the target directly and should not unwrap either. You rarely need to write these methods, but knowing they exist explains why \`errors.Is\` can match errors that are not literally the same value.

### Multiple wrapped errors: \`errors.Join\` and multiple \`%w\` (Go 1.20)

Go 1.20 made wrapping multi-error aware:

- \`errors.Join(errs ...error)\` returns an error that wraps all the non-nil errors given to it, or nil if all are nil. Its message is the messages of the joined errors separated by newlines. It implements \`Unwrap() []error\`.
- \`fmt.Errorf\` accepts **more than one** \`%w\`, and the returned error wraps all of them, in argument order.
- \`errors.Is\` and \`errors.As\` were updated to walk the resulting tree, depth first, checking each error before its children.

\`\`\`go
err := errors.Join(
	&ValidationError{Field: "email", Reason: "is required"},
	&ValidationError{Field: "age", Reason: "must be positive"},
)
fmt.Println(err)
// validation failed: email is required
// validation failed: age must be positive
\`\`\`

\`errors.Join\` is a natural fit for **validation**, where you want to report every problem at once, and for cleanup code that can fail in more than one way (for example closing two resources). One detail from the docs: \`errors.Unwrap\` only calls \`Unwrap() error\`, so it returns nil for an error produced by \`Join\`. Use \`errors.Is\` and \`errors.As\`, which understand both forms.

Be careful when a joined error reaches the HTTP edge: its \`Error()\` text concatenates everything inside it, which may include internal details. Map it explicitly instead of sending its text.

### Comparing errors: what not to do

- Do not compare error strings (\`err.Error() == "user not found"\`). Messages change, and wrapping changes them.
- Do not use \`==\` with sentinels that may be wrapped. Use \`errors.Is\`.
- Do not use a type assertion on an error that may be wrapped. Use \`errors.As\` (or \`errors.AsType\`).

---

## 4. Domain errors versus infrastructure errors, and translating at layer boundaries

### Two kinds of failure

The interview question is really about separating two categories of failure:

- **Expected business (domain) errors.** The request cannot be fulfilled because of a rule or a state of the data: the user does not exist, the email is already taken, the password is wrong, a field is invalid, the caller is not allowed. These are normal outcomes. The client can often fix them, and they usually map to 4xx responses.
- **Unexpected infrastructure failures.** Something the service depends on broke: the database is unreachable, a query timed out, a disk is full, an upstream service returned 500, a JSON document you wrote yourself cannot be decoded. The client did nothing wrong, cannot fix it, and should get a generic 5xx response.

A third, smaller category sits in between: **the caller went away or ran out of time**. That is covered in chapter 9.

The distinction matters because the two categories are handled differently at the edge: business errors get a specific, safe message; infrastructure failures get logged in full and answered generically.

### Layers and boundaries

In a hexagonal (ports and adapters) or clean architecture, dependencies point inward:

\`\`\`
HTTP handler  ->  service (use cases)  ->  domain
                       |
                       v
              repository port  <-  Postgres/GORM adapter
\`\`\`

The domain and the service define **ports** (interfaces) and the errors that belong to their vocabulary. Adapters implement the ports and talk to technology such as GORM, pgx or an external API. The rule for errors follows from this: **an adapter translates technology errors into the vocabulary of the port it implements**, so the layers inside never need to know which database or driver is in use.

### The repository translates

\`\`\`go
// domain/errors.go
var (
	ErrNotFound   = errors.New("user not found")
	ErrEmailTaken = errors.New("email already in use")
)

// postgres/user_repository.go
func (r *UserRepository) FindByID(ctx context.Context, id string) (*domain.User, error) {
	var m userModel
	err := r.db.WithContext(ctx).First(&m, "id = ?", id).Error
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		return nil, fmt.Errorf("find user %s: %w", id, domain.ErrNotFound)
	case err != nil:
		return nil, fmt.Errorf("find user %s: %w", id, err)
	}
	return m.toDomain(), nil
}
\`\`\`

Notice the difference between the two branches:

- **Not found** is translated. \`gorm.ErrRecordNotFound\` is replaced by \`domain.ErrNotFound\`, wrapped with context. The service can check \`errors.Is(err, domain.ErrNotFound)\` without importing GORM. If the repository is rewritten with pgx, it maps \`pgx.ErrNoRows\` to the same domain error and nothing above changes.
- **Anything else** is an infrastructure failure. Wrapping it with \`%w\` keeps the driver error in the chain, which is useful in logs. Because the repository's contract only promises \`domain.ErrNotFound\` as a recognizable condition, callers should treat every other error as unexpected. If you want to be stricter about leaking driver details into upper layers, you can wrap the infrastructure error in your own type, for example a \`StorageError\` with an \`Unwrap\` method, so the cause is still visible in logs but callers depend only on your type.

The same translation applies to constraint violations. A unique index violation on the email column means "email already taken", a business conflict, not a server failure. With pgx you can detect it through the SQLSTATE code:

\`\`\`go
var pgErr *pgconn.PgError
if errors.As(err, &pgErr) && pgErr.Code == "23505" { // unique_violation
	return fmt.Errorf("insert user: %w", domain.ErrEmailTaken)
}
\`\`\`

GORM can do a similar translation for you when \`TranslateError\` is enabled in its configuration, which turns driver-specific errors into errors such as \`gorm.ErrDuplicatedKey\`. The details matter in an interview:

- \`TranslateError\` and \`ErrDuplicatedKey\` arrived in **GORM v1.25.0** (April 2023). \`ErrForeignKeyViolated\` followed in v1.25.2.
- Translation only happens if the dialector implements GORM's \`ErrorTranslator\` interface. The Postgres driver (\`gorm.io/driver/postgres\`) has shipped one since v1.5.0. Since GORM v1.26.0, enabling \`TranslateError\` with a dialector that does not implement it logs a warning.
- Early Postgres driver releases had gaps: v1.5.0 only recognized \`*pgconn.PgError\`, and v1.5.1 added a fallback for the other Postgres driver GORM supports. Check the versions you actually use.
- **The translated error used to replace the original.** Until \`gorm.io/driver/postgres\` v1.6.1, the translator returned \`gorm.ErrDuplicatedKey\` on its own, so the \`*pgconn.PgError\` was gone and could not be recovered with \`Unwrap\`. Since v1.6.2 (July 2026) it returns \`fmt.Errorf("%w: %w", gorm.ErrDuplicatedKey, pgErr)\`, which keeps the original. The MySQL driver still returns the translated error alone.
- **\`ErrDuplicatedKey\` does not say which constraint failed.** If \`users\` has unique indexes on both email and username, \`errors.Is(err, gorm.ErrDuplicatedKey)\` is true for either one. \`pgconn.PgError.ConstraintName\` names the index, for example \`users_email_key\`.

That last point is a good argument for translating yourself in the adapter, where you still have the driver error:

\`\`\`go
var pgErr *pgconn.PgError
if errors.As(err, &pgErr) && pgErr.Code == "23505" { // unique_violation
	switch pgErr.ConstraintName {
	case "users_email_key":
		return fmt.Errorf("insert user: %w", domain.ErrEmailTaken)
	case "users_username_key":
		return fmt.Errorf("insert user: %w", domain.ErrUsernameTaken)
	}
}
return fmt.Errorf("insert user: %w", err)
\`\`\`


### The service adds business meaning and context

The service layer orchestrates rules. It returns domain errors for business outcomes and wraps infrastructure errors with context about the use case:

\`\`\`go
func (s *UserService) Register(ctx context.Context, email, name string) (*domain.User, error) {
	var problems []error
	if email == "" {
		problems = append(problems, &domain.ValidationError{Field: "email", Reason: "is required"})
	}
	if name == "" {
		problems = append(problems, &domain.ValidationError{Field: "name", Reason: "is required"})
	}
	if len(problems) > 0 {
		return nil, errors.Join(problems...)
	}
	// Early, friendly check only. The real guarantee is the unique index,
	// translated by Insert when it returns a 23505.
	_, err := s.repo.FindByEmail(ctx, email)
	switch {
	case err == nil:
		return nil, fmt.Errorf("register: %w", domain.ErrEmailTaken)
	case !errors.Is(err, domain.ErrNotFound):
		return nil, fmt.Errorf("register: check existing email: %w", err)
	}
	u := &domain.User{Email: email, Name: name}
	if err := s.repo.Insert(ctx, u); err != nil {
		return nil, fmt.Errorf("register: %w", err)
	}
	return u, nil
}
\`\`\`

Two details in this function are easy to miss:

- **The \`FindByEmail\` check is a check-then-act.** Two concurrent registrations with the same email can both find nothing, and both go on to \`Insert\`. The check only gives a friendly answer early. The real guarantee is the **unique index** on the email column: the second \`Insert\` fails with SQLSTATE \`23505\`, and the repository translates that into \`domain.ErrEmailTaken\`, as shown above. This is the same check-then-act pattern discussed in *Safe concurrency in Go* and *Concurrency, parallelism and the Go scheduler*.
- **Keep the email out of the error text.** Writing \`fmt.Errorf("register %s: ...", email)\` would put the email in the error. An email address is personal data, and error text ends up in logs, which contradicts the rule in chapter 2: identifiers yes, secrets no. Under Brazil's LGPD, personal data in logs is still personal data. If you need to correlate, log an internal user ID instead.

The validation branch uses \`errors.Join\` of two \`ValidationError\` values, as chapter 3 recommends, so each field gets its own error. Chapter 5 shows how the HTTP edge collects all of them.

What the service does **not** do: it does not choose an HTTP status code, it does not write the HTTP response, and it does not log the error just to return it (chapter 7).

### Should domain errors know about HTTP?

A common design puts an HTTP status on the domain error type, for example a struct with \`Code\`, \`Message\` and \`HTTPStatus\`. It is convenient, because the handler can read the status directly. The cost is coupling: the domain now imports \`net/http\` and assumes it is being called over HTTP. The same service might be called from a CLI, a message consumer or a gRPC server, where "404" means nothing, and a queue consumer would need a different mapping (retry or dead-letter).

The cleaner split is:

- The domain and service speak in **domain errors** (sentinels and types).
- The **HTTP edge** owns a mapping from domain errors to status codes and response bodies.

This is exactly what the tips for this question say: do not decide the HTTP status inside the domain.

**Bridge to your experience:** in EduNex, a Go backend you wrote, the user repository checks \`errors.Is(err, gorm.ErrRecordNotFound)\` and returns a not-found domain error instead of the GORM error, and unexpected database errors are wrapped with a message such as "failed to fetch user". The \`domain_errors\` package defines a \`DomainError\` with \`Code\`, \`Message\`, \`HTTPStatus\` and \`Cause\`, an \`Unwrap\` method that returns the cause, and an \`Is\` method that matches domain errors by code, so \`errors.Is\` works across wrapped values. A \`handleDomainError\` helper in the handlers uses \`errors.As\` to find the \`DomainError\` and responds with its \`Code\` and \`Message\`. This is a solid base for an interview story. You can also show judgment by noting the trade-off: because \`DomainError\` carries \`HTTPStatus\` and the package imports \`net/http\`, the domain knows about HTTP, and in a new design you might move that mapping to the HTTP edge. Keeping \`HTTPStatus\` in the domain is a pragmatic and common choice when HTTP is the only entry point. The cost shows up when a second consumer appears, such as the queue worker in EduNex (chapter 7). Also, when the error is not a \`DomainError\`, \`handleDomainError\` falls back to \`err.Error()\` as the message, which could expose internal details if a raw error ever reaches it (in the current handlers, the errors passed to it come from services that return domain errors); the safe fallback is a fixed "internal server error" message (chapter 5).

---
## 5. The HTTP edge: mapping errors to safe, consistent responses

The HTTP handler (or a single error-handling helper or middleware used by all handlers) is the **boundary** where internal errors become responses. It has two jobs that pull in opposite directions: tell the client enough to act, and tell it nothing about how the server works inside.

### What can leak

The OWASP Error Handling Cheat Sheet lists what error messages can reveal to an attacker: stack traces, file paths, software versions and database queries, which expose internal APIs, connected services and component versions. Its guidance:

- **Never return exception text.** Map known errors to messages you wrote, and use a generic message for everything else.
- **Do not forward errors from databases or other services.** Log them, then return your own message.
- Use a **standard format** for API errors, such as RFC 9457 Problem Details.
- Return an **opaque reference** (a request ID) with unexpected failures, and log it with the error so support can find the entry.
- Keep diagnostics in **protected logs**, and never log secrets such as passwords.

A typical leak in Go looks like this:

\`\`\`go
if err != nil {
	http.Error(w, err.Error(), http.StatusInternalServerError) // may contain SQL, hosts, paths
	return
}
\`\`\`

### A consistent error body

RFC 9457 (which obsoletes RFC 7807) defines *Problem Details*, a JSON object served with the media type \`application/problem+json\`. Its standard members are:

| Member | Meaning |
|---|---|
| \`type\` | A URI that identifies the problem type. Defaults to \`about:blank\` |
| \`title\` | A short, human-readable summary of the problem type, stable across occurrences |
| \`status\` | The HTTP status code, repeated for convenience. It must match the real response status |
| \`detail\` | A human-readable explanation specific to this occurrence |
| \`instance\` | A URI that identifies this specific occurrence |

You can add extension members, such as a list of field errors or a request ID. The RFC's security section warns that the details must be vetted, because they can leak information that compromises the system or users' privacy, and it discourages exposing implementation details such as stack dumps.

You do not have to adopt RFC 9457 literally. A small body such as \`{"code": "USER_NOT_FOUND", "message": "user not found", "request_id": "..."}\` follows the same principles: a stable machine-readable code, a safe message, and a correlation ID. What matters is that **every** error response from the API uses the same shape.

### One mapping function at the edge

\`\`\`go
type problem struct {
	Type      string         \`json:"type"\`
	Title     string         \`json:"title"\`
	Status    int            \`json:"status"\`
	Detail    string         \`json:"detail,omitempty"\`
	RequestID string         \`json:"request_id,omitempty"\`
	Errors    []fieldProblem \`json:"errors,omitempty"\`
}

type fieldProblem struct {
	Field  string \`json:"field"\`
	Reason string \`json:"reason"\`
}

func writeError(w http.ResponseWriter, r *http.Request, err error) {
	reqID := RequestIDFromContext(r.Context())

	status, title, detail := http.StatusInternalServerError, "Internal Server Error", "an unexpected error occurred"
	var fieldErrs []fieldProblem

	switch verrs := collectValidationErrors(err); {
	case len(verrs) > 0:
		status, title, detail = http.StatusBadRequest, "Validation failed", "one or more fields are invalid"
		for _, v := range verrs {
			fieldErrs = append(fieldErrs, fieldProblem{Field: v.Field, Reason: v.Reason})
		}
	case errors.Is(err, domain.ErrNotFound):
		status, title, detail = http.StatusNotFound, "Not Found", "user not found"
	case errors.Is(err, domain.ErrEmailTaken):
		status, title, detail = http.StatusConflict, "Conflict", "email already in use"
	case errors.Is(err, domain.ErrInvalidCreds):
		status, title, detail = http.StatusUnauthorized, "Unauthorized", "invalid credentials"
	case errors.Is(err, context.DeadlineExceeded):
		status, title, detail = http.StatusGatewayTimeout, "Gateway Timeout", "the request took too long"
	case errors.Is(err, context.Canceled) && r.Context().Err() != nil:
		// The client went away. An internal cancel leaves r.Context() alive,
		// and that case falls through to the generic 500.
		loggerFrom(r.Context()).InfoContext(r.Context(), "request canceled by client",
			"err", err, "method", r.Method, "path", r.URL.Path)
		return
	}

	if status >= 500 {
		// Log the full chain once, here, with the request ID.
		loggerFrom(r.Context()).ErrorContext(r.Context(), "request failed",
			"err", err, "method", r.Method, "path", r.URL.Path, "status", status)
	}

	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(problem{
		Type: "about:blank", Title: title, Status: status, Detail: detail, RequestID: reqID,
		Errors: fieldErrs,
	})
}
\`\`\`

The important properties:

- **The default is a generic 500.** Unknown errors, which include every infrastructure failure, fall through to a fixed message. Nothing from \`err.Error()\` reaches the client unless the error was recognized as safe.
- **Business errors are recognized explicitly** with \`errors.Is\` and \`errors.As\`, which see through wrapping added by the service and repository.
- **Order matters** when one error could match more than one case. Put the most specific checks first.
- **Validation messages are written by you**, inside your own error type, so they are safe to show.
- **A cancellation is only treated as a client disconnect if the request's own context ended.** \`context.Canceled\` can also come from inside the server: an \`errgroup\` canceling sibling calls after one of them failed, a \`cancel()\` you called yourself, or shutdown. In those cases the client is still connected. If the handler returned without writing, \`net/http\` would send **200 OK with an empty body**. Checking \`r.Context().Err() != nil\` confirms that this request's context was canceled; otherwise the error falls through to the generic 500.
- **The request ID is returned**, so a user can report it and you can find the log line.

### Returning every validation error

\`errors.As\` finds the **first** match in the error tree. If the service returns \`errors.Join\` of several \`ValidationError\` values, as \`Register\` does in chapter 4, a single \`errors.As(err, &verr)\` would report only the first field. To report all of them, walk the tree yourself, following both \`Unwrap() error\` and \`Unwrap() []error\`:

\`\`\`go
// collectValidationErrors returns every *domain.ValidationError in err's tree.
// errors.As stops at the first match, so a joined validation error would lose
// all but its first problem.
func collectValidationErrors(err error) []*domain.ValidationError {
	var out []*domain.ValidationError
	var walk func(error)
	walk = func(e error) {
		if e == nil {
			return
		}
		if v, ok := e.(*domain.ValidationError); ok {
			out = append(out, v)
		}
		switch u := e.(type) {
		case interface{ Unwrap() []error }:
			for _, c := range u.Unwrap() {
				walk(c)
			}
		case interface{ Unwrap() error }:
			walk(u.Unwrap())
		}
	}
	walk(err)
	return out
}
\`\`\`

\`writeError\` puts the collected problems in an \`errors\` extension member of the Problem Details body, which RFC 9457 allows:

\`\`\`json
{
  "type": "about:blank",
  "title": "Validation failed",
  "status": 400,
  "detail": "one or more fields are invalid",
  "errors": [
    {"field": "email", "reason": "is required"},
    {"field": "name", "reason": "is required"}
  ]
}
\`\`\`

An alternative is a dedicated type such as \`ValidationErrors []FieldError\` with its own \`Error()\` method, returned by the service instead of a \`Join\`. It is simpler at the edge, because one \`errors.As\` finds the whole list, but every place that builds validation errors has to use it. Walking the tree keeps the service free to return a single \`ValidationError\` or a \`Join\` of them.

### Status codes worth knowing

| Situation | Status |
|---|---|
| Malformed JSON or invalid parameter syntax | 400 Bad Request |
| Well-formed request that breaks a validation rule | 400, or 422 Unprocessable Content |
| Missing or invalid authentication | 401 Unauthorized |
| Authenticated but not allowed | 403 Forbidden |
| Resource does not exist (or is hidden from this caller) | 404 Not Found |
| Conflict with current state, such as a duplicate email | 409 Conflict |
| Unexpected server failure | 500 Internal Server Error |
| Upstream dependency failed | 502 Bad Gateway or 503 Service Unavailable |
| A deadline expired while waiting for work | 504 Gateway Timeout |

### Security nuances

- **Authentication errors should not reveal which part failed.** "Invalid credentials" for both unknown email and wrong password avoids account enumeration, as OWASP notes for login, registration and password recovery.
- **The same message is not enough if the timing differs.** If the "no such user" path returns before the password hash is checked, it answers much faster than the "wrong password" path, and an attacker can enumerate accounts by response time. Compare against a fixed dummy hash when the user does not exist, so both paths do the same password-hashing work.
- **Sometimes 404 is safer than 403.** If telling a caller that a resource exists but belongs to someone else leaks information, return 404.
- **Watch for errors after the response started.** Once headers are written, the status cannot change. OWASP notes that a central handler cannot replace a response that has already started; log the failure and end the response.

### Handlers stay thin

\`\`\`go
func (h *UserHandler) GetUser(w http.ResponseWriter, r *http.Request) {
	u, err := h.svc.GetUser(r.Context(), r.PathValue("id"))
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}
\`\`\`

Every handler calls the same mapping function, so the error format and the safety rules are defined in one place.

---

## 6. Logging once, at the boundary, with \`slog\` and request IDs

### The "log and return" anti-pattern

A very common habit is to log an error and then return it:

\`\`\`go
u, err := s.repo.FindByID(ctx, id)
if err != nil {
	log.Printf("find user: %v", err) // logs
	return nil, err                  // and returns: two decisions for one error
}
\`\`\`

If the repository, the service and the handler all do this, one failure produces three or four log lines with slightly different text, and none of them has the full picture of the request. Cheney calls this handling an error more than once: logs fill with duplicates, and it becomes hard to count how many requests actually failed.

The fix is to **separate adding context from handling**:

- Intermediate layers **add context** and return: \`fmt.Errorf("get user %s: %w", id, err)\`.
- The **boundary that handles the error**, usually the HTTP edge or a worker's top level, logs it **once**, with the whole chain.

### Structured logging with \`log/slog\` (Go 1.21)

Go 1.21 added \`log/slog\`, a structured logging package. Each record has a time, a level, a message and key-value attributes, which log systems can index and filter. \`JSONHandler\` writes one JSON object per line, which is what most log aggregators expect.

\`\`\`go
logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
slog.SetDefault(logger)
\`\`\`

Useful pieces:

- Levels: \`Debug\`, \`Info\`, \`Warn\`, \`Error\`.
- \`logger.With("request_id", id)\` returns a logger that adds those attributes to every record, so you do not repeat them on each call.
- The \`Context\` variants, such as \`ErrorContext(ctx, ...)\`, pass the request context to the handler, which lets custom handlers pull values such as a trace ID from it.
- Since **Go 1.22**, \`go vet\` warns about \`slog\` calls with mismatched key-value pairs, for example a key without a value. The Go 1.22 release notes list this under new vet warnings; the Go 1.21 notes, which introduced \`log/slog\`, do not mention it.

### Request IDs and correlation

A request ID ties together the response the client saw, the log line with the full error, and any logs from downstream calls.

\`\`\`go
type ctxKey int

const (
	requestIDKey ctxKey = iota
	loggerKey
)

func RequestIDFromContext(ctx context.Context) string {
	id, _ := ctx.Value(requestIDKey).(string)
	return id
}

func loggerFrom(ctx context.Context) *slog.Logger {
	if l, ok := ctx.Value(loggerKey).(*slog.Logger); ok {
		return l
	}
	return slog.Default()
}

func WithRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-ID")
		if id == "" || len(id) > 64 {
			id = newRequestID()
		}
		w.Header().Set("X-Request-ID", id)
		ctx := context.WithValue(r.Context(), requestIDKey, id)
		ctx = context.WithValue(ctx, loggerKey, slog.Default().With("request_id", id))
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
\`\`\`

Design notes:

- Accept an incoming \`X-Request-ID\` only if you trust the caller (for example an internal gateway), and validate its length and characters, because it ends up in your logs. Otherwise generate your own.
- Return the ID in the response header and in error bodies.
- \`context.Value\` is appropriate here: request IDs and request-scoped loggers are request-scoped data that crosses API boundaries, which is what the \`context\` docs allow values for.

### What to log, and at which level

- **5xx**: log at \`Error\` with the full chain (\`"err", err\`), method, path, and request ID. Optionally add the user ID, never the token.
- **4xx**: usually do not log at \`Error\`. If you log them at all, use \`Info\` or \`Debug\`, or count them in metrics. Otherwise normal client mistakes look like server incidents.
- **Client disconnected** (\`context.Canceled\`): \`Info\` at most.
- Never log passwords, tokens, authorization headers or full request bodies that may contain secrets. OWASP reminds us that moving details into logs does not make them harmless.

### Redacting secrets

"Never log tokens" is a rule; \`slog\` gives you two mechanisms to enforce it:

\`\`\`go
// Secret is a slog.LogValuer that never logs its contents.
type Secret string

func (Secret) LogValue() slog.Value { return slog.StringValue("[REDACTED]") }

func redactingLogger(buf *bytes.Buffer) *slog.Logger {
	return slog.New(slog.NewJSONHandler(buf, &slog.HandlerOptions{
		ReplaceAttr: func(groups []string, a slog.Attr) slog.Attr {
			switch a.Key {
			case "password", "token", "authorization":
				return slog.String(a.Key, "[REDACTED]")
			}
			return a
		},
	}))
}
\`\`\`

- A type that implements \`slog.LogValuer\` controls how it is logged. The \`slog\` docs include an example of a token whose \`LogValue\` avoids revealing it. If passwords and tokens are stored in a \`Secret\`, logging one by mistake writes \`[REDACTED]\`.
- \`ReplaceAttr\` in the handler options rewrites attributes by key, which catches values logged as plain strings under known names such as \`password\` or \`authorization\`.

Neither replaces care about what goes into the error text itself, because \`"err", err\` logs \`err.Error()\`.

### Logging is not the only record

Because the error is logged once with its full chain, the chain itself acts as a breadcrumb trail: \`get user 42: find user 42: dial tcp 10.0.0.5:5432: connect: connection refused\`. That is why adding context at each layer matters: it replaces the repeated log lines.

### Stack traces

Go errors do not carry stack traces. The chain built with \`%w\` plays that role: \`register: insert user: ...\` tells you which layers the error passed through and what each one was doing, which is usually what you need. If you do need a stack, capture it where the error is handled, at the edge, or in a \`recover\`, with \`debug.Stack()\` or \`runtime.Stack\`, and write it to the log, never to the response. The recovery middleware in chapter 8 does exactly that. \`github.com/pkg/errors\` popularized errors that capture a stack when they are created, but the standard library never adopted that approach, and the context chain is the idiomatic substitute.

---

## 7. Handle each error once

Cheney's rule: **handling an error means making a decision about it**, and each error should be handled once.

- **Zero decisions** means ignoring the error, for example \`_ = f.Close()\` without a reason. The Code Review Comments say not to discard errors with \`_\` unless you have checked that failure does not matter.
- **One decision** is correct: return it with context, retry it, translate it, or log it and respond.
- **Two or more decisions** is the log-and-return pattern, or logging and then also translating and logging again higher up.

Some actions look like handling but are not decisions about the outcome. Adding context and returning is not handling; it is annotating. Checking \`errors.Is(err, domain.ErrNotFound)\` in the service to decide on a business rule *is* a decision, and if the service fully resolves the situation (for example, treats "not found" as "create a new one"), it should not also return the error.

Deferred cleanup deserves care. \`defer f.Close()\` ignores the error from \`Close\`, which is acceptable for read-only files but can hide lost data for files opened for writing, because the final flush may fail at close. A common pattern is to capture it into a named return value:

\`\`\`go
func writeReport(path string, data []byte) (err error) {
	f, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("create report: %w", err)
	}
	defer func() {
		if cerr := f.Close(); cerr != nil && err == nil {
			err = fmt.Errorf("close report: %w", cerr)
		}
	}()
	if _, err := f.Write(data); err != nil {
		return fmt.Errorf("write report: %w", err)
	}
	return nil
}
\`\`\`

Since Go 1.20 you could also combine both failures with \`errors.Join(err, cerr)\` if callers need to see each one.

### A second boundary: the queue worker

The HTTP handler is not the only place where errors are finally handled. In a background worker, the boundary is the **job runner**, and the decision is not "which status code" but **retry, fail permanently, or record the failure**. The mapping becomes error → retry / permanent failure / saved error message.

**Bridge to your experience:** EduNex has a job queue stored in Postgres. Jobs live in an \`analysis_jobs\` table, and workers claim them with \`SELECT ... FOR UPDATE SKIP LOCKED\`, woken by \`LISTEN\`/\`NOTIFY\` with a polling fallback. In the \`develop\` branch, each worker runs jobs through \`safeHandleJob\` (\`internal/infra/queue/job_manager.go\`), which recovers from a panic, logs it and calls \`handleJobFailure\`. Failures go through \`handleJobFailure\` to \`MarkJobFailed\` (\`internal/infra/postgres/analysis_job_repository.go\`), which saves the message in the job's \`error_message\` column and either puts the job back to \`pending\` for another attempt or marks it \`failed\` once it reaches \`MaxAttempts\` (3 by default). Note that the column is \`error_message\`, not \`last_error\`. One caveat if you tell this story: \`safeHandleJob\` exists on \`develop\`, not on \`main\`, where the worker calls the job processing directly.

In that code every failure is treated the same way and retried until the attempt limit. A useful refinement, and a good interview point, is to decide from the error itself:

- A **validation or business error**, such as an unsupported file or a lesson plan that no longer exists, will fail the same way every time. Mark the job as failed without retrying.
- An **infrastructure failure**, such as the database being unavailable or an upstream timeout, may succeed later. Retry it, with a limit on attempts.

That decision needs to inspect domain errors with \`errors.Is\` and \`errors.As\`, exactly like the HTTP mapping. This is the most concrete argument for keeping \`HTTPStatus\` out of the domain: the worker has no HTTP response, but it still needs to know what kind of error it received. A domain error that describes the condition (invalid input, not found, conflict) serves both consumers; a status code only serves HTTP.

---
## 8. Panics: not for business errors, and recovery at the edge

### What a panic does

The *Defer, Panic, and Recover* blog post describes the mechanics. When a function panics, its execution stops, its deferred functions run, and the panic moves to its caller, repeating until every function in that goroutine has returned. If nothing recovers it, **the program crashes**. Panics can be explicit (\`panic(v)\`) or caused by runtime errors such as a nil pointer dereference, an out-of-range index, or a concurrent map write.

\`recover\` only works **inside a deferred function**, and only for panics in the **same goroutine**. The *Safe concurrency in Go* topic covers the goroutine case in depth: a panic in a worker goroutine crashes the whole process unless that goroutine recovers it at its own boundary.

### Why panic is not for recoverable business errors

- A business error is expected. The caller needs to react to it, and an error return makes that explicit in the function signature.
- A panic skips normal returns and, without recovery, takes down the server for every user because one request referenced a missing user.
- Panics produce stack traces, which are for programmers, not for API clients.

Good uses of panic are rare and mostly about **programmer errors** and **impossible states**: a package initialized with invalid configuration at startup, a broken invariant that means the program cannot continue safely, or registration mistakes such as \`http.ServeMux\` panicking when two conflicting patterns are registered. Some libraries use panic internally and convert it back to an error at their boundary; the blog post cites \`encoding/json\`, and notes that the convention in Go libraries is that even when a package panics internally, its external API returns errors.

### \`net/http\` already recovers handler panics

The \`net/http\` server recovers panics from \`ServeHTTP\`. It logs a stack trace to the server error log and closes the connection (or sends an HTTP/2 stream reset). So a panicking handler does not crash the server, but the client gets a **dropped connection** instead of a clean 500 response, and the log line does not carry your request ID. (\`http.ErrAbortHandler\` is a special panic value that aborts a handler without logging a stack trace.)

That is why services add their own recovery middleware: it turns the panic into a logged error with the request ID and a generic 500 in the standard error format.

\`\`\`go
// statusWriter records whether the response has started.
type statusWriter struct {
	http.ResponseWriter
	wrote bool
}

func (w *statusWriter) WriteHeader(code int) {
	w.wrote = true
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	w.wrote = true
	return w.ResponseWriter.Write(b)
}

// Unwrap lets http.ResponseController reach the original writer.
func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func Recover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sw := &statusWriter{ResponseWriter: w}
		defer func() {
			p := recover()
			if p == nil {
				return
			}
			if p == http.ErrAbortHandler {
				panic(p) // let the server handle its own abort signal
			}
			loggerFrom(r.Context()).ErrorContext(r.Context(), "panic recovered",
				"panic", fmt.Sprint(p),
				"stack", string(debug.Stack()),
				"method", r.Method,
				"path", r.URL.Path,
			)
			if sw.wrote {
				// Headers already sent: a 500 body would be appended to the partial
				// response. Abort instead, so the client sees a broken response.
				panic(http.ErrAbortHandler)
			}
			writeError(sw, r, errPanic)
		}()
		next.ServeHTTP(sw, r)
	})
}

var errPanic = errors.New("panic in handler")
\`\`\`

Because \`errPanic\` matches none of the business cases, \`writeError\` answers with the generic 500 and the request ID. It also logs the error, so as written a panic produces two error log lines: "panic recovered" with the stack, and "request failed" from \`writeError\`. If you want a single log line per panic, log it only in the recovery middleware and have \`writeError\` skip errors that wrap \`errPanic\`, for example by checking \`errors.Is(err, errPanic)\` before logging. The stack trace goes to the log, never to the client.

**If the handler already wrote headers before it panicked**, the same problem described in chapter 5 applies: the status cannot change. Calling \`writeError\` then logs \`http: superfluous response.WriteHeader call\` and appends the 500 body to the partial response, so the client receives a 200 with a mixed body. The \`statusWriter\` wrapper records whether anything was written. In that case the middleware only logs and then panics with \`http.ErrAbortHandler\`, which the server recovers without logging another stack trace and which aborts the response, so the client sees a broken connection instead of a response that looks complete. The wrapper implements \`Unwrap\`, so \`http.ResponseController\` can still reach the original \`ResponseWriter\`.

Middleware order matters: the request ID middleware must wrap the recovery middleware, so the recovered panic is logged with the ID.

Most frameworks ship recovery middleware (for example Echo's \`middleware.Recover\`). If you use one, check that it logs with your request ID and returns your standard error body.

---

## 9. Errors and context: cancellation, deadlines and causes

Every request carries a \`context.Context\`, and database calls and outgoing HTTP calls should receive it. When the context ends, those calls return an error related to the context.

- \`ctx.Err()\` returns \`context.Canceled\` when the context was canceled for some reason other than its deadline, and \`context.DeadlineExceeded\` when its deadline passed.
- For an HTTP request, \`r.Context()\` is canceled when the client closes the connection, when an HTTP/2 request is canceled, or when \`ServeHTTP\` returns. Server timeouts such as \`ReadTimeout\` do not cancel it (see *Safe concurrency in Go*).
- A server-side timeout, for example from \`http.TimeoutHandler\` or your own \`context.WithTimeout\`, produces \`context.DeadlineExceeded\` in the handler's context.
- \`http.TimeoutHandler\` does more than cancel the context, though. When the time limit is reached, it responds itself with **503 Service Unavailable** and its own message, and later writes by the handler fail with \`http.ErrHandlerTimeout\`. So if your handler notices the deadline and calls \`writeError\`, the 504 it writes never reaches the client. Keep that in mind when testing: a unit test of \`writeError\` can show 504, while the running server behind \`TimeoutHandler\` answers 503.

Drivers usually wrap these errors, so check with \`errors.Is\`:

\`\`\`go
if errors.Is(err, context.Canceled) {
	// possibly the client disconnected; at the HTTP edge, confirm with r.Context().Err() != nil (chapter 5)
}
if errors.Is(err, context.DeadlineExceeded) {
	// a deadline expired: 504, and worth logging
}
\`\`\`

Why it matters for error handling:

- **Do not report client disconnects as 500s.** They inflate your error rate and hide real failures. There is usually no client left to receive a response.
- **A deadline is different.** The client may still be connected, and a 504 (or 503) is appropriate. Repeated deadline errors point to a slow dependency.

### Causes (Go 1.20 and 1.21)

\`context.WithCancelCause\` (Go 1.20), and \`context.WithDeadlineCause\` and \`context.WithTimeoutCause\` (Go 1.21), let you attach a specific error explaining *why* the context was canceled. \`context.Cause(ctx)\` returns that error, or the same value as \`ctx.Err()\` if no cause was set. Note that \`ctx.Err()\` still returns \`context.Canceled\` or \`context.DeadlineExceeded\`; only \`Cause\` returns your error.

\`\`\`go
ctx, cancel := context.WithTimeoutCause(r.Context(), 2*time.Second, ErrUserLookupBudget)
defer cancel()
\`\`\`

If the lookup exceeds two seconds, \`ctx.Err()\` is \`context.DeadlineExceeded\`, while \`context.Cause(ctx)\` is \`ErrUserLookupBudget\`. This helps in logs: you can record which budget ran out instead of a generic deadline message.

---

## 10. Testing error paths

Error handling code is easy to get subtly wrong, so test it at each boundary.

### Repository and service: assert with \`errors.Is\`

\`\`\`go
func TestGetUser_NotFound(t *testing.T) {
	svc := NewUserService(fakeRepo{err: fmt.Errorf("find: %w", domain.ErrNotFound)})

	_, err := svc.GetUser(context.Background(), "missing")

	if !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("got %v, want ErrNotFound", err)
	}
}
\`\`\`

Use \`errors.Is\` and \`errors.As\` in tests, not string comparison, so the test still passes when someone adds context, and fails when someone accidentally breaks the chain by switching \`%w\` to \`%v\`.

### HTTP edge: status, body shape, and no leaks

\`\`\`go
func TestWriteError_DoesNotLeakInternals(t *testing.T) {
	dbErr := fmt.Errorf("find user 42: %w",
		errors.New(\`pq: relation "users" does not exist (host=db.internal user=app)\`))

	req := httptest.NewRequest(http.MethodGet, "/users/42", nil)
	rec := httptest.NewRecorder()

	writeError(rec, req, dbErr)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
	body := rec.Body.String()
	for _, leak := range []string{"pq:", "relation", "db.internal", "user=app"} {
		if strings.Contains(body, leak) {
			t.Errorf("response leaks %q: %s", leak, body)
		}
	}
}
\`\`\`

Also test:

- Each business error maps to the right status and code.
- A validation error returns the field information.
- A panic in a handler produces a 500 in the standard format, not a dropped connection.
- A canceled context does not produce a 500 log entry.
- An internal cancellation, where the request context is still alive, returns 500 instead of an empty 200.
- A joined validation error returns every field in the \`errors\` member.
- A panic after the handler wrote part of the response does not append a 500 body.

### Logging: capture the output

Give the code a \`*slog.Logger\` that writes to a buffer (or use a custom handler) and assert that an unexpected error is logged once, with the request ID, and that a 404 is not logged at error level.

### Fakes for ports

Because the service depends on a repository port, tests can use a small fake that returns the domain errors you want. This is one of the payoffs of translating errors at the repository boundary: the fake does not need to imitate GORM or pgx errors.

---

## 11. How to answer Q16 in an interview

When the interviewer asks: *"How do you handle errors in Go across multiple application layers, and how do you preserve enough context for debugging without exposing sensitive details to API clients?"*, aim for a structured answer of about 90 seconds with five parts:

1. **Errors are values, and context is added with wrapping.** Each layer adds what it was doing with \`fmt.Errorf("...: %w", err)\`. \`%w\` keeps the cause in the chain so \`errors.Is\` and \`errors.As\` still work.
2. **Translate at boundaries.** The repository converts driver errors such as \`gorm.ErrRecordNotFound\` or \`sql.ErrNoRows\` into domain errors such as \`ErrNotFound\`, so upper layers do not depend on the database library. Wrapping an error makes it part of your API, so you do not wrap implementation details you do not want to commit to.
3. **Separate business errors from infrastructure failures.** Expected outcomes such as not found, conflict or validation are domain errors. Unexpected failures are wrapped and treated as internal errors. The domain does not decide HTTP status codes.
4. **Map at the HTTP edge.** One function maps domain errors to status, a stable code and a safe message, ideally in a consistent format such as RFC 9457. Unknown errors become a generic 500 with a request ID. SQL, paths and stack traces never go to the client.
5. **Log once, at the boundary.** Inner layers add context and return. The edge logs unexpected errors once, with the full chain, using structured logging (\`slog\`) and the request ID. Panic is not for business errors; recovery middleware at the edge turns panics into a logged 500.

### Example spoken answer

> "I treat errors as values that travel up through the layers, and each layer adds context about what it was doing with fmt.Errorf and %w. Because %w keeps the original error in the chain, code higher up can still use errors.Is or errors.As to recognize it.
>
> At boundaries I translate. For example, in a repository I map gorm.ErrRecordNotFound to a domain error like ErrNotFound, so the service and the handlers don't depend on GORM. I'm careful with wrapping, because wrapping an error makes it part of the API of that layer.
>
> I separate expected business errors, like not found, conflict or validation, from unexpected infrastructure failures, like the database being down. The domain returns domain errors and doesn't decide HTTP status codes.
>
> The HTTP handler, or one shared error helper, is where errors become responses. It maps known domain errors to the right status, a stable code and a safe message, in one consistent format. Anything unknown becomes a generic 500 with a request ID, and the client never sees SQL, file paths or stack traces.
>
> For debugging, I don't log the same error in every layer. Inner layers wrap and return, and the edge logs unexpected errors once, with the full chain, using slog and the request ID, so I can find that request in the logs. And I don't use panic for business errors. If a handler panics, recovery middleware logs it with the request ID and returns a generic 500."

### Connecting to your experience

You can add one sentence about your Go backend work: "In EduNex, a Go backend I wrote, the repository maps GORM's record-not-found error to a domain not-found error, and a shared handler helper uses errors.As to turn domain errors into a JSON response with a code and a message." If asked how you would improve it, mention moving the HTTP status out of the domain error type and making sure unknown errors return a fixed message instead of \`err.Error()\`. Only say what you actually did; do not describe production incidents you did not have.

### Common interviewer traps

- Saying you always wrap with \`%w\`. Sometimes \`%v\` is right, to avoid exposing implementation details.
- Checking errors with \`==\` or by comparing \`err.Error()\` strings.
- Returning \`err.Error()\` to the client for 500 responses.
- Logging in every layer "to be safe".
- Putting HTTP status codes in the domain and calling it clean architecture without mentioning the coupling.
- Using panic and recover as a substitute for returning errors.`,
  sources: [
    {
      "title": "Error handling and Go",
      "author": "Andrew Gerrand (The Go Blog)",
      "url": "https://go.dev/blog/error-handling-and-go",
      "type": "article"
    },
    {
      "title": "Errors are values",
      "author": "Rob Pike (The Go Blog)",
      "url": "https://go.dev/blog/errors-are-values",
      "type": "article"
    },
    {
      "title": "Working with Errors in Go 1.13",
      "author": "Damien Neil and Jonathan Amsterdam (The Go Blog)",
      "url": "https://go.dev/blog/go1.13-errors",
      "type": "article"
    },
    {
      "title": "Package errors",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/errors",
      "type": "doc"
    },
    {
      "title": "Package fmt (Errorf and the %w verb)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/fmt",
      "type": "doc"
    },
    {
      "title": "Go 1.20 Release Notes (errors.Join, multiple %w)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.20",
      "type": "doc"
    },
    {
      "title": "Go 1.26 Release Notes (errors.AsType)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.26",
      "type": "doc"
    },
    {
      "title": "Don't just check errors, handle them gracefully",
      "author": "Dave Cheney",
      "url": "https://dave.cheney.net/2016/04/27/dont-just-check-errors-handle-them-gracefully",
      "type": "article"
    },
    {
      "title": "Go Code Review Comments: Error Strings and Handle Errors",
      "author": "The Go Team",
      "url": "https://go.dev/wiki/CodeReviewComments#error-strings",
      "type": "doc"
    },
    {
      "title": "Effective Go: Errors",
      "author": "The Go Team",
      "url": "https://go.dev/doc/effective_go#errors",
      "type": "doc"
    },
    {
      "title": "Go FAQ: Why does Go not have exceptions?",
      "author": "The Go Team",
      "url": "https://go.dev/doc/faq",
      "type": "doc"
    },
    {
      "title": "Defer, Panic, and Recover",
      "author": "The Go Blog",
      "url": "https://go.dev/blog/defer-panic-and-recover",
      "type": "article"
    },
    {
      "title": "Package log/slog",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/log/slog",
      "type": "doc"
    },
    {
      "title": "Go 1.21 Release Notes (log/slog, WithDeadlineCause and WithTimeoutCause)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.21",
      "type": "doc"
    },
    {
      "title": "Package context",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/context",
      "type": "doc"
    },
    {
      "title": "Package net/http (panic recovery in the server, ErrAbortHandler)",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/net/http",
      "type": "doc"
    },
    {
      "title": "RFC 9457: Problem Details for HTTP APIs",
      "author": "IETF",
      "url": "https://www.rfc-editor.org/rfc/rfc9457.html",
      "type": "doc"
    },
    {
      "title": "Error Handling Cheat Sheet",
      "author": "OWASP",
      "url": "https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html",
      "type": "doc"
    },
    {
      "title": "GORM: Error handling (TranslateError)",
      "author": "GORM",
      "url": "https://gorm.io/docs/error_handling.html",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "GopherCon 2016: Don't Just Check Errors Handle Them Gracefully - Dave Cheney",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=lsBF58Q-DnY",
      "duration": "22:13"
    },
    {
      "title": "GopherCon 2019: Handling Go Errors - Marwan Sulaiman",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=4WIhhzTTd0Y",
      "duration": "31:54"
    },
    {
      "title": "GopherCon 2020: Working with Errors - Jonathan Amsterdam",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=IKoSsJFdRtI",
      "duration": "18:10"
    },
    {
      "title": "GopherCon 2023: Structured Logging for the Standard Library - Jonathan Amsterdam",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=rJfvv_c9mYU",
      "duration": "20:05"
    }
  ],
  interviewQuestion: {
    question: "How do you handle errors in Go across multiple application layers, and how do you preserve enough context for debugging without exposing sensitive details to API clients?",
    tips: `- Explique como acrescentar contexto ao erro com fmt.Errorf e %w, preservando a causa para inspeção com errors.Is e errors.As.
- Diferencie erros esperados de negócio, como recurso inexistente, de falhas inesperadas de infraestrutura. Não decida o status HTTP dentro do domínio.
- Na borda HTTP, mapeie erros para respostas consistentes e seguras. Não devolva SQL, credenciais ou detalhes internos ao cliente.
- Evite registrar o mesmo erro em todas as camadas. Preserve contexto e registre na fronteira responsável pelo tratamento, com request ID.
- Se perguntarem sobre panic, explique que não é o mecanismo normal para erros recuperáveis de negócio.`,
  },
  followUps: [
    {
      question: "What is the difference between %w and %v in fmt.Errorf?",
      answerOutline: `- Both produce the same error text. The difference is what programs can do with the result.
- \`%w\` makes the returned error implement \`Unwrap\`, so the operand stays in the chain and \`errors.Is\` and \`errors.As\` can find it. The operand must be an error.
- \`%v\` only copies the text. The original error cannot be inspected by code.
- Use \`%w\` when callers are meant to recognize the cause. Use \`%v\` when the cause is an implementation detail you do not want to make part of your API.`,
    },
    {
      question: "When should you not wrap an error?",
      answerOutline: `- When wrapping would expose implementation details. The Go 1.13 blog gives the example of a function that uses \`database/sql\`: if it wraps \`sql.ErrNoRows\` with \`%w\`, callers can check for \`sql.ErrNoRows\`, and the function must keep returning it even after switching database libraries.
- At a layer boundary where you translate instead: a repository maps \`gorm.ErrRecordNotFound\` to a domain \`ErrNotFound\` rather than wrapping the GORM error.
- Rule of thumb from the post: wrap to expose, do not wrap to preserve an abstraction.`,
    },
    {
      question: "What is the difference between errors.Is and errors.As?",
      answerOutline: `- \`errors.Is(err, target)\` checks whether any error in the chain matches a specific **value**, usually a sentinel such as \`domain.ErrNotFound\`.
- \`errors.As(err, &target)\` checks whether any error in the chain has a specific **type**, and if so stores it in \`target\` so you can read its fields, for example \`*ValidationError\`.
- Both walk the whole chain (a tree since Go 1.20), unlike \`==\` and type assertions, which only look at the top error.
- Since Go 1.26, \`errors.AsType[E](err)\` does the same as \`As\` but returns the value and a boolean.`,
    },
    {
      question: "Why not compare errors with == or by their message?",
      answerOutline: `- \`==\` fails as soon as the sentinel is wrapped with \`%w\`, because the top-level error is now a different value. \`errors.Is\` follows the chain.
- Messages are for humans and can change, and wrapping adds prefixes, so comparing \`err.Error()\` is brittle.
- Each call to \`errors.New\` creates a distinct value, so comparing against a new \`errors.New("...")\` with the same text is always false.`,
    },
    {
      question: "How do you keep database or internal details out of API responses?",
      answerOutline: `- Never send \`err.Error()\` for unexpected failures. Map known domain errors to messages you wrote, and return a fixed generic message for everything else.
- Translate driver errors at the repository boundary, so upper layers deal with domain errors.
- Return a request ID with the error and log the full chain with the same ID, so engineers can debug without exposing details.
- Test it: make the repository fail with an error containing SQL or a host name and assert the response body does not contain it.`,
    },
    {
      question: "Why is logging and returning the same error a problem?",
      answerOutline: `- Logging and returning are two decisions about one error. If every layer does it, one failure produces several duplicate log lines.
- Intermediate layers should add context with \`%w\` and return. The boundary that handles the error, usually the HTTP edge or the top of a worker, logs it once with the full chain and the request ID.
- 4xx business errors usually do not need error-level logs; unexpected 5xx failures do.`,
    },
    {
      question: "Should domain errors carry HTTP status codes?",
      answerOutline: `- It is convenient, but it couples the domain to HTTP: the domain package imports \`net/http\`, and other entry points such as a CLI, a queue consumer or gRPC get a status that means nothing to them.
- Prefer domain errors (sentinels and types) in the domain and service, and a mapping from domain errors to status and body at the HTTP edge.
- If a project already stores the status on the domain error, it still works; just be able to explain the trade-off. It is a pragmatic choice when HTTP is the only entry point, and the cost appears with a second consumer, such as a queue worker, which needs retry or permanent failure instead of a status.
- In EduNex, \`DomainError\` carries \`HTTPStatus\`, and the worker decides retries by attempt count, not by the kind of error. That is a concrete example to mention.`,
    },
    {
      question: "What happens if a handler panics, and how do you deal with it?",
      answerOutline: `- A panic runs deferred functions and unwinds the current goroutine. If nothing recovers it, the program crashes. \`recover\` only works inside a deferred function in the same goroutine.
- The \`net/http\` server recovers panics from handlers, logs a stack trace and closes the connection, so the client gets a dropped connection rather than a clean 500.
- Add recovery middleware at the edge that logs the panic and stack with the request ID and writes your standard generic 500 response. Re-panic with \`http.ErrAbortHandler\` if you receive it.
- Do not use panic for expected business errors; return errors instead.`,
    },
    {
      question: "How do you handle context.Canceled and context.DeadlineExceeded?",
      answerOutline: `- Check with \`errors.Is\`, because drivers usually wrap these errors.
- \`context.Canceled\` on a request usually means the client disconnected. Do not count it as a server error; log it at info level at most. At the HTTP edge, confirm it with \`r.Context().Err() != nil\`, because the cancel can be internal while the client is still connected (follow-up 13).
- \`context.DeadlineExceeded\` means a deadline expired, often a slow dependency. Respond with 504 (or 503) and log it.
- \`context.Cause(ctx)\` returns the cause set with \`WithCancelCause\` (Go 1.20) or \`WithDeadlineCause\`/\`WithTimeoutCause\` (Go 1.21), which tells you why the context ended.`,
    },
    {
      question: "What did Go 1.20 add for errors?",
      answerOutline: `- \`errors.Join\`, which returns an error wrapping several errors, with their messages separated by newlines.
- Multiple \`%w\` verbs in one \`fmt.Errorf\` call.
- \`errors.Is\` and \`errors.As\` were updated to inspect multiply wrapped errors, walking the tree depth first.
- \`errors.Join\` is useful for validation that reports all problems at once, and for cleanup that can fail in several ways. \`errors.Unwrap\` does not unwrap joined errors; use \`Is\` and \`As\`.`,
    },
    {
      question: "Why can a function return a nil error that is not == nil?",
      answerOutline: `- An \`error\` is an interface, and an interface value is nil only if both its type and its value are nil.
- If a function returns a typed nil pointer, for example \`var e *MyError = nil; return e\`, the returned \`error\` holds a type and compares not equal to nil, so \`if err != nil\` is true.
- Return a literal \`nil\` instead of a nil pointer stored in a concrete error variable.`,
    },
    {
      question: "How do you test error handling?",
      answerOutline: `- In service and repository tests, assert with \`errors.Is\` and \`errors.As\`, not by comparing strings.
- At the HTTP edge, use \`httptest\` to check the status, the body shape, and that internal details do not leak.
- Test panic recovery and canceled requests.
- Use fakes for repository ports that return domain errors, which is easy when the repository translates driver errors.`,
    },
    {
      question: "Why check r.Context().Err() and not just errors.Is(err, context.Canceled)?",
      answerOutline: `- \`context.Canceled\` only tells you that *some* context was canceled. It can be an internal one: an \`errgroup\` canceling its siblings, a \`cancel()\` in your own code, or shutdown.
- In those cases the client is still connected. If the handler returns without writing, \`net/http\` sends 200 OK with an empty body, which hides a real failure.
- \`r.Context().Err() != nil\` confirms that this request's own context ended, which for a server request means the client closed the connection, the HTTP/2 request was canceled, or \`ServeHTTP\` returned.
- So treat it as a disconnect only when both are true; otherwise log it and answer with the generic 500.`,
    },
    {
      question: "Your service checks if the email exists before inserting. Is that enough?",
      answerOutline: `- No. It is a check-then-act: two concurrent registrations can both find no existing user and both try to insert.
- The real guarantee is a unique index on the email column. The losing insert fails with SQLSTATE \`23505\`, and the repository translates that into \`ErrEmailTaken\`.
- The lookup is still useful as an early, friendly answer, but it is an optimization, not the guarantee.
- If you rely on GORM's \`ErrDuplicatedKey\`, remember that it does not tell you which unique index was violated; \`pgconn.PgError.ConstraintName\` does.`,
    },
    {
      question: "How do you get a stack trace for a Go error?",
      answerOutline: `- Ordinary Go errors do not carry stack traces. The chain of context added with \`%w\` plays that role, showing which layers the error passed through.
- If you need a stack, capture it where the error is handled, at the HTTP edge or in a worker's boundary, or inside \`recover\`, using \`debug.Stack()\` or \`runtime.Stack\`, and log it with the request ID.
- Never send a stack trace to the client.
- \`github.com/pkg/errors\` attached stacks to errors when they were created, but the standard library did not adopt that model; wrapping with context is the idiomatic approach.`,
    },
    {
      question: "How would errors map in a queue worker instead of an HTTP handler?",
      answerOutline: `- The boundary is the job runner, not an HTTP handler. The mapping is error → retry, permanent failure, or a saved error message, not error → status code.
- Validation or business errors should not be retried, because they will fail again. Infrastructure failures can be retried, with a limit on attempts.
- In EduNex, the Postgres-backed queue saves the failure in \`analysis_jobs.error_message\` through \`MarkJobFailed\`, and retries until \`MaxAttempts\`. On \`develop\`, \`safeHandleJob\` recovers panics in a job and marks that job as failed.
- This is why domain errors should describe the condition rather than carry an HTTP status: the worker needs the condition, not the status.`,
    },
  ],
  exercise: `## Exercise: Build a three-layer API and prove errors stay safe

Build a small Go module with three layers: a repository, a service and HTTP handlers. Use in-memory storage if you do not want to run Postgres; the repository can return \`sql.ErrNoRows\`-like errors of your own, or you can use a real database.

### Part 1: Domain errors and translation
1. Define \`domain.ErrNotFound\`, \`domain.ErrEmailTaken\` and a \`*domain.ValidationError\` with \`Field\` and \`Reason\`.
2. In the repository, translate "not found" into \`fmt.Errorf("find user %s: %w", id, domain.ErrNotFound)\`, and wrap any other failure with context.
3. In the service, add context to repository errors and return validation errors for bad input, joining them with \`errors.Join\` when several fields are invalid. Do not import \`net/http\` in the domain or the service.
4. Make the repository translate a unique violation on insert (\`23505\`) into \`domain.ErrEmailTaken\`, and treat any earlier lookup by email as only an early check.

### Part 2: The HTTP edge
1. Write one \`writeError\` function that maps domain errors with \`errors.Is\` and \`errors.As\` to status, code and safe message, and returns a generic 500 with a request ID for anything else.
2. Add request ID middleware and structured \`slog\` logging at the edge for 5xx only.
3. Add recovery middleware that logs panics with the request ID and returns the standard 500 body, and that does not write a 500 body if the handler already wrote headers.
4. Make \`writeError\` treat \`context.Canceled\` as a client disconnect only when \`r.Context().Err() != nil\`, and return every validation error in an \`errors\` member of the response.

### Part 3: Break it and fix it
1. Temporarily make the 500 branch return \`err.Error()\`. Write a test that makes the repository fail with an error containing \`relation "users" does not exist\` and watch it fail.
2. Restore the generic message and watch the test pass.
3. Add a log line in the repository and in the service, send one failing request, and count the log lines. Remove them and confirm the error is logged once with the full chain.
4. Replace one \`%w\` with \`%v\` in the repository and see which \`errors.Is\` test fails.

### What "done" looks like
- \`go vet ./...\` and \`go test ./...\` pass.
- A missing user returns 404 with your standard error body; a duplicate email returns 409; invalid input returns 400 with field information for every invalid field.
- A database failure returns 500 with a generic message and a request ID, and exactly one error log line with the same request ID and the full chain.
- A panic in a handler returns the standard 500 body instead of a dropped connection.
- You can explain out loud why the repository translates instead of wrapping the driver error, and why the domain does not know HTTP status codes.`,
  checklist: [
    {
      "id": "c1",
      "label": "Explain `%w` versus `%v`, and when not wrapping protects an abstraction"
    },
    {
      "id": "c2",
      "label": "Use `errors.Is` and `errors.As` on wrapped errors, and explain `errors.Join` and multiple `%w` from Go 1.20"
    },
    {
      "id": "c3",
      "label": "Separate business errors from infrastructure failures, and translate driver errors into domain errors at the repository boundary"
    },
    {
      "id": "c4",
      "label": "Map errors at the HTTP edge to a consistent, safe response with a request ID, without leaking internals"
    },
    {
      "id": "c5",
      "label": "Log each unexpected error once at the boundary with structured logging and a request ID"
    },
    {
      "id": "c6",
      "label": "Explain why panic is not for business errors, and how recovery middleware turns a handler panic into a logged 500"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q16 and connect it to your own Go code without inventing details"
    }
  ],
  sourceQuestion: 16,
};
