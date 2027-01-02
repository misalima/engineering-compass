import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "go-gorm-sqlx-pool-tx",
  moduleId: "go-interviews",
  title: "GORM vs sqlx, pooling and transactions",
  summary: "Choose ORM vs sqlx by control needs; configure sql.DB pool limits; pass *sql.Tx explicitly.",
  status: "researched",
  reading: `## 1. \`database/sql\` is a pool, not a connection

Everything in this topic sits on top of one standard library package, \`database/sql\`. GORM and sqlx both use it underneath, and the pgx driver plugs into it. So the first thing to understand is what a \`*sql.DB\` actually is.

### Opening a database

\`\`\`go
import (
	"database/sql"

	_ "github.com/jackc/pgx/v5/stdlib" // registers the "pgx" driver
)

db, err := sql.Open("pgx", dsn)
\`\`\`

The blank import runs the driver's \`init\` function, which registers it under a name (\`"pgx"\`). \`sql.Open\` looks up that name and returns a \`*sql.DB\`. The important detail is in the sqlx guide, which describes the same type: a \`DB\` instance is **not a connection**, but an abstraction that represents a database and maintains a connection pool internally. \`sql.Open\` usually does not connect at all. It validates the arguments and returns a handle; the first real connection is opened when an operation needs one. If you want to fail fast at startup when the DSN is wrong or the database is down, call \`Ping\` or \`PingContext\`:

\`\`\`go
ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
defer cancel()
if err := db.PingContext(ctx); err != nil {
	return fmt.Errorf("database not reachable: %w", err)
}
\`\`\`

### What the pool does

The Go database documentation explains the design: some database libraries are built around a connection that can only run one operation at a time, and \`database/sql\` bridges that gap by managing a pool of connections behind a handle that is safe for concurrent use by many goroutines. When you call \`Query\` or \`Exec\` on a \`*sql.DB\`:

1. The package takes an idle connection from the pool, or opens a new one if none is idle and the limit allows it.
2. It runs the statement on that connection.
3. It returns the connection to the pool when the operation is finished.

"Finished" is the subtle part. For \`Exec\`, the operation is finished when the statement completes. For \`Query\`, the connection stays checked out **until the \`*sql.Rows\` is closed or fully iterated**, because the rows are streamed from that connection. This is the root of the most common pool leak, covered in chapter 4.

Two consequences follow directly:

- **Create one \`*sql.DB\` per database and share it.** It is concurrency-safe, it owns the pool, and creating one per request would create a new pool each time.
- **Never assume two calls on \`*sql.DB\` use the same connection.** This is why transactions cannot be done by sending \`BEGIN\` with \`db.Exec\`: the next \`db.Exec\` may run on a different connection. The sqlx guide shows exactly this broken pattern and says it "will not work if connection pool > 1".

### Closing

\`db.Close()\` closes the pool. It is meant to be called once, when the program shuts down, not after each query. In a server, close it during graceful shutdown after the HTTP server has stopped accepting requests, as EduNex does in \`cmd/app/main.go\` (chapter 15).

---

## 2. Connections that stay pinned: \`Rows\`, \`Tx\`, \`Conn\` and \`Stmt\`

Most operations borrow a connection and give it back quickly. Four things hold on to a specific connection for longer, and knowing which ones they are explains most pool problems.

### \`*sql.Rows\`

A \`Query\` returns a cursor. The connection is held until the cursor is closed. The rules from the \`database/sql\` documentation:

- Always \`defer rows.Close()\` right after checking the error from \`Query\`. Closing is idempotent.
- If \`rows.Next()\` returns false and there are no more result sets, the \`Rows\` are closed automatically. So a loop that reads every row releases the connection even without \`Close\`, but a loop that stops early (a \`break\`, a \`return\` on error) does not.
- After the loop, check \`rows.Err()\`. \`Next\` returns false both at the end of the data and when an error interrupted the iteration, and only \`Err\` tells the two apart.

\`\`\`go
rows, err := db.QueryContext(ctx, "SELECT id, email FROM users WHERE active = $1", true)
if err != nil {
	return nil, fmt.Errorf("list users: %w", err)
}
defer rows.Close()

var users []User
for rows.Next() {
	var u User
	if err := rows.Scan(&u.ID, &u.Email); err != nil {
		return nil, fmt.Errorf("scan user: %w", err)
	}
	users = append(users, u)
}
if err := rows.Err(); err != nil {
	return nil, fmt.Errorf("iterate users: %w", err)
}
return users, nil
\`\`\`

\`QueryRow\` and \`QueryRowContext\` are safer by construction: the error is stored and returned by \`Scan\`, and \`Scan\` closes the rows. If no row matches, \`Scan\` returns \`sql.ErrNoRows\`.

### \`*sql.Tx\`

A transaction is a sequence of statements on **one** connection, between \`BEGIN\` and \`COMMIT\` or \`ROLLBACK\`. So \`BeginTx\` takes a connection out of the pool and keeps it until the transaction ends. The sqlx guide puts it plainly: a \`Tx\` binds a single connection for its whole life and releases it only on \`Commit\` or \`Rollback\`, and if neither is called the connection is held until garbage collection. Inside a transaction, use the \`tx\` methods, not the \`db\` methods. The Go documentation warns that calling non-transaction \`sql.DB\` methods while a transaction is open runs them outside the transaction, which gives an inconsistent view and can even deadlock (chapter 4).

### \`*sql.Conn\`

\`db.Conn(ctx)\` (added in Go 1.9) returns a dedicated connection for cases where a sequence of operations must run on the same connection but is not a transaction: session settings, temporary tables, or \`LISTEN\`. You must call \`conn.Close()\` to return it to the pool; here \`Close\` does not close the network connection, it releases it back to the pool. With pgx, \`conn.Raw\` gives access to the underlying \`*pgx.Conn\` for features such as \`CopyFrom\`.

### \`*sql.Stmt\`

A prepared statement created with \`db.Prepare\` is a handle that \`database/sql\` prepares **on each connection as needed**. Because connections come and go, the package may prepare the same statement again on another connection, and a statement can end up prepared several times on the server. Prepared statements are tied to connections, which matters behind a transaction-mode pooler such as PgBouncer (chapter 3). For PostgreSQL, pgx already caches prepared statements per connection by default, so manual \`Prepare\` is rarely needed.

---

## 3. Pool settings: the four knobs, and how to size them

### The settings

| Method | What it controls | Default | Since |
|---|---|---|---|
| \`SetMaxOpenConns(n)\` | Maximum open connections, in use plus idle | 0, unlimited | Go 1.2 |
| \`SetMaxIdleConns(n)\` | Maximum idle connections kept in the pool | 2 | Go 1.1 |
| \`SetConnMaxLifetime(d)\` | Maximum age of a connection before it is closed | 0, no limit | Go 1.6 |
| \`SetConnMaxIdleTime(d)\` | Maximum time a connection may stay idle before it is closed | 0, no limit | Go 1.15 |

The version column comes from the "added in" notes on pkg.go.dev, and the Go 1.15 release notes announce \`SetConnMaxIdleTime\`. Details that matter:

- **\`SetMaxOpenConns\`**: once the limit is reached, new operations **wait** for a connection to be returned. The Go documentation compares this to acquiring a lock or semaphore and warns that your application can deadlock waiting for a connection.
- **\`SetMaxIdleConns\`**: if it is larger than \`MaxOpenConns\`, it is reduced to match. If \`n <= 0\`, no idle connections are kept, and every operation may need a new connection. The default of 2 is documented as something that "may change in a future release".
- **\`SetConnMaxLifetime\`** and **\`SetConnMaxIdleTime\`**: expired connections may be closed lazily before reuse. A lifetime limit is useful when a load balancer or proxy sits in front of the database, so connections are recycled and can be redistributed. An idle time limit lets you raise the idle limit for bursts and still release connections when traffic goes quiet.

A typical configuration:

\`\`\`go
func configurePool(db *sql.DB) {
	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(30 * time.Minute)
	db.SetConnMaxIdleTime(5 * time.Minute)
}
\`\`\`

### Why the default idle limit causes churn

If your service regularly runs more than 2 queries at the same time, the default of 2 idle connections means connections are opened and closed repeatedly. I measured this on this machine with a local PostgreSQL 17: 5 bursts of 10 concurrent queries each.

| \`MaxIdleConns\` | Connections closed because of the idle limit (\`MaxIdleClosed\`) |
|---|---|
| 2 (default) | 40 |
| 10 | 0 |

Each closed connection is a new TCP connection, authentication and session setup the next time it is needed. A common rule is to set \`MaxIdleConns\` equal to \`MaxOpenConns\` and use \`SetConnMaxIdleTime\` to release idle connections later.

### Sizing against PostgreSQL

PostgreSQL uses one backend process per connection. \`max_connections\` defaults to 100, and \`superuser_reserved_connections\` (3 by default) keeps a few slots for administrators. Brandur Leach's article *How to Manage Connections Efficiently in Postgres, or Any Database* describes running out of connections as one of the first operational problems new users hit, notes that raising \`max_connections\` has a performance and memory cost, and points out that managed providers often allow far fewer connections than 100.

The budget is shared by **every** client:

\`\`\`text
(pool size per instance × number of instances) + workers + admin tools + migrations <= usable connections
\`\`\`

I reproduced the failure locally with a role that has \`CONNECTION LIMIT 5\`. Two simulated app instances each tried to hold 3 connections: the first got 3, the second got 2, and its next attempt failed with \`53300 too many connections for role "q2limited"\`.

So:

- With 4 replicas and a budget of 80 connections for the app, each instance gets about 20.
- Remember background workers in the same process. They use the same pool, so a pool that is fine for HTTP traffic can be exhausted when workers are busy.
- Bigger is not always faster. Beyond the number of queries the database can actually run in parallel, more connections add contention and context switching. Start small, measure, and increase only if the pool is the bottleneck.

### PgBouncer

PgBouncer is a connection pooler that sits between applications and PostgreSQL. It has three modes:

- **Session pooling**: a server connection is assigned to a client for as long as the client stays connected. All features work.
- **Transaction pooling**: a server connection is assigned only for the duration of a transaction. This multiplexes many clients onto few server connections, but breaks session features.
- **Statement pooling**: transaction pooling that also forbids multi-statement transactions.

In transaction pooling, PgBouncer's feature table marks \`SET\`/\`RESET\`, \`LISTEN\`, \`PREPARE\`/\`DEALLOCATE\` and session-level advisory locks as not supported. Protocol-level prepared statements work only if \`max_prepared_statements\` is set to a non-zero value. The pgx documentation recommends \`QueryExecModeExec\` (or \`QueryExecModeCacheDescribe\`) for transaction pooling, and says not to use \`QueryExecModeDescribeExec\` there, because PgBouncer may assign a different server connection between the describe and execute steps.

This matters for EduNex: its job queue uses \`LISTEN\`/\`NOTIFY\` through \`lib/pq\` on a separate connection. \`LISTEN\` does not work through transaction pooling, so the listener needs a direct connection or session pooling.

With PgBouncer, the app pool and the pooler pool are different things: the app pool limits how many connections the app opens to PgBouncer, and PgBouncer limits how many server connections it opens to PostgreSQL.

### Watching the pool: \`DBStats\`

\`db.Stats()\` returns a \`DBStats\` snapshot:

| Field | Meaning |
|---|---|
| \`MaxOpenConnections\` | The configured limit |
| \`OpenConnections\` | Established connections, in use and idle |
| \`InUse\` | Connections currently in use |
| \`Idle\` | Idle connections |
| \`WaitCount\` | Total number of times a caller waited for a connection |
| \`WaitDuration\` | Total time spent waiting for a connection |
| \`MaxIdleClosed\` | Connections closed because of \`SetMaxIdleConns\` |
| \`MaxIdleTimeClosed\` | Connections closed because of \`SetConnMaxIdleTime\` |
| \`MaxLifetimeClosed\` | Connections closed because of \`SetConnMaxLifetime\` |

\`WaitCount\` and \`WaitDuration\` are the signals that the pool is too small or that connections are being held too long. In a test on this machine, 6 concurrent \`pg_sleep(0.2)\` calls with \`MaxOpenConns = 2\` produced \`WaitCount = 4\` and about 1.2 s of total wait. Export these values as metrics and alert on a growing wait count.

---
## 4. Leaks: rows left open and transactions never finished

A pool leak happens when a connection is checked out and never returned. The pool does not know the caller forgot it, so the connection stays "in use" and the pool slowly runs out. When all connections are stuck, every new query waits, and requests pile up.

### Rows not closed

\`\`\`go
// Leak: returns before the rows are closed when Scan fails,
// and the early return skips rows.Close.
func findEmails(db *sql.DB) ([]string, error) {
	rows, err := db.Query("SELECT email FROM users")
	if err != nil {
		return nil, err
	}
	var emails []string
	for rows.Next() {
		var e string
		if err := rows.Scan(&e); err != nil {
			return nil, err // rows never closed
		}
		emails = append(emails, e)
	}
	return emails, rows.Err()
}
\`\`\`

The fix is one line: \`defer rows.Close()\` immediately after the error check.

Measured on this machine with \`MaxOpenConns = 2\`: after two \`Query\` calls whose \`Rows\` were never closed and never fully iterated, a third query waited until its 300 ms context deadline and failed with \`context deadline exceeded\`. \`DBStats\` showed \`OpenConnections: 2\`, \`InUse: 2\`, \`Idle: 0\` and \`WaitCount: 1\`. After closing the two leaked \`Rows\`, the same query succeeded. In a separate test with \`MaxOpenConns = 1\`, three queries that were iterated until \`Next\` returned false released the connection even without \`Close\`, which confirms the automatic close at the end of iteration.

### Transactions not committed or rolled back

If a function begins a transaction and returns on an error path without \`Commit\` or \`Rollback\`, the connection stays pinned and the transaction stays open on the server. Measured with \`MaxOpenConns = 1\`: while a transaction was open, another query waited until its deadline, and \`pg_stat_activity\` showed the pinned backend as \`idle in transaction\`. An idle-in-transaction session is worse than a busy one: it also holds locks and keeps old row versions from being cleaned up.

### The \`defer tx.Rollback()\` pattern

The Go documentation's transaction example uses this pattern:

\`\`\`go
func transfer(ctx context.Context, db *sql.DB, from, to int64, amount int64) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin transfer: %w", err)
	}
	defer tx.Rollback() // no-op after a successful Commit

	if _, err := tx.ExecContext(ctx,
		"UPDATE accounts SET balance = balance - $1 WHERE id = $2", amount, from); err != nil {
		return fmt.Errorf("debit: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		"UPDATE accounts SET balance = balance + $1 WHERE id = $2", amount, to); err != nil {
		return fmt.Errorf("credit: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit transfer: %w", err)
	}
	return nil
}
\`\`\`

After \`Commit\`, the deferred \`Rollback\` returns \`sql.ErrTxDone\` and does nothing. On every error path, and on a panic, it rolls back and releases the connection. If you care about rollback failures, you can log them, but the usual pattern ignores the error from the deferred rollback.

### Using \`db\` inside a transaction

Measured with \`MaxOpenConns = 1\`: inside an open transaction, \`db.QueryRowContext(...)\` waited until its deadline, because the only connection was held by the transaction, while \`tx.QueryRowContext(...)\` succeeded. With a larger pool the call would not hang, but it would run **outside** the transaction, on another connection, and would not see the transaction's uncommitted changes.

### Deadlocks caused by the pool limit

Because waiting for a connection behaves like waiting for a lock, code that holds one connection and then asks for another can deadlock. The classic case is a transaction that calls \`db\` instead of \`tx\` when the pool is full: every connection is held by a transaction, and each transaction waits for a free connection that only another transaction could release. Keeping transactions short and always using \`tx\` inside them avoids it.

---

## 5. Contexts: timeouts and cancellation for queries and transactions

Go 1.8 added context support to \`database/sql\`, with methods ending in \`Context\`. The release notes list three benefits: connections are closed and returned to the pool when the request is done, in-progress queries can be canceled if the driver supports it, and waiting for a connection from the pool can be canceled.

### Propagate the caller's context

In an HTTP server, pass \`r.Context()\` down to the repository, as covered in Q1 and Q17. When the client disconnects or a deadline expires, the query is canceled instead of continuing to use a connection and database CPU for a response nobody will read.

\`\`\`go
func (r *UserRepository) GetByID(ctx context.Context, id int64) (*User, error) {
	var u User
	err := r.db.QueryRowContext(ctx,
		"SELECT id, email FROM users WHERE id = $1", id).Scan(&u.ID, &u.Email)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get user %d: %w", id, err)
	}
	return &u, nil
}
\`\`\`

Measured on this machine: \`SELECT pg_sleep(5)\` with a 200 ms context deadline returned \`timeout: context deadline exceeded\` after about 201 ms, and shortly afterwards no backend for that client was still active on the server. pgx forwards the cancellation to PostgreSQL, so the query stops on the server too.

The context also bounds the wait for a pool connection. That is why the leaked-rows test in chapter 4 failed with a deadline error instead of hanging forever.

### \`BeginTx\` and its context

The context passed to \`BeginTx\` is used **until the transaction is committed or rolled back**. If it is canceled, \`database/sql\` rolls the transaction back, and \`Commit\` returns an error. Measured: after canceling the context of an open transaction that had updated a row, the next \`Exec\` and the \`Commit\` both returned \`sql: transaction has already been committed or rolled back\`, and the row kept its original value.

This has a practical consequence: do not start a transaction with a context that may be canceled for reasons unrelated to the transaction and then expect to commit later. Use the request context so that a disconnected client releases the transaction, but be aware that the rollback happens automatically.

### Timeouts per operation

A deadline for one query can be derived from the request context:

\`\`\`go
qctx, cancel := context.WithTimeout(ctx, 2*time.Second)
defer cancel()
rows, err := db.QueryContext(qctx, "SELECT ...")
\`\`\`

On the server side, PostgreSQL's \`statement_timeout\` is another layer of protection, but it applies to the session, so set it with care behind transaction pooling.

---
## 6. Transactions: atomicity and the basic API

A transaction groups several operations so that either all of them take effect or none does. The Go documentation describes the workflow: begin the transaction, perform the operations, commit if nothing failed, roll back if something failed. It also says not to send \`BEGIN\` and \`COMMIT\` directly with \`Exec\`, because that can leave the database in an unpredictable state, especially in concurrent programs.

\`\`\`go
tx, err := db.BeginTx(ctx, &sql.TxOptions{
	Isolation: sql.LevelSerializable,
	ReadOnly:  false,
})
\`\`\`

\`TxOptions\` can request an isolation level and a read-only transaction. If \`Isolation\` is zero, the database default is used, which for PostgreSQL is read committed. If the driver does not support the requested level, \`BeginTx\` returns an error. \`Begin\` is the older form and uses \`context.Background()\` internally.

If \`Commit\` fails, the documentation says all results from queries and statements on the transaction should be treated as invalid. Even if \`Rollback\` fails, the transaction is no longer valid and has not been committed.

---

## 7. Isolation levels in PostgreSQL

Isolation decides what one transaction can see of other concurrent transactions. The PostgreSQL documentation describes four standard levels, but internally implements three: read uncommitted behaves like read committed.

| Level | Dirty read | Nonrepeatable read | Phantom read | Serialization anomaly |
|---|---|---|---|---|
| Read committed (default) | Not possible | Possible | Possible | Possible |
| Repeatable read | Not possible | Not possible | Not possible in PostgreSQL | Possible |
| Serializable | Not possible | Not possible | Not possible | Not possible |

### Read committed

Each **statement** sees a snapshot of data committed before that statement began. Two \`SELECT\`s in the same transaction can see different data if another transaction commits in between. For \`UPDATE\`, \`DELETE\` and \`SELECT ... FOR UPDATE\`, if the target row was changed by a concurrent transaction, PostgreSQL waits for that transaction, and if it committed, re-evaluates the \`WHERE\` clause on the updated row. This is fine for simple updates of known rows, such as \`UPDATE accounts SET balance = balance - 100 WHERE id = 1\`, but it is not enough when a decision depends on data read earlier in the transaction.

### Repeatable read

The transaction sees a snapshot taken at its first statement, and keeps it until the end. If it tries to update or lock a row that another transaction changed after that snapshot, it fails with \`could not serialize access due to concurrent update\`. PostgreSQL implements repeatable read with snapshot isolation, which still allows some serialization anomalies, such as **write skew**.

### Serializable

Serializable works like repeatable read but also tracks read/write dependencies between concurrent transactions (predicate locks, visible as \`SIReadLock\` in \`pg_locks\`). These locks do not block; they are used to detect dangerous patterns and abort one transaction with \`could not serialize access due to read/write dependencies among transactions\`. Serialization failures use SQLSTATE \`40001\`.

### Measured: write skew

The classic example: two doctors, Alice and Bob, are both on call. Each one checks that at least one other doctor is on call and then takes themselves off call. If both do it at the same time, nobody is left on call, which no serial order would allow.

I ran this on this machine with two concurrent transactions, synchronized so that both read before either wrote:

| Isolation | Doctors still on call | Errors |
|---|---|---|
| Read committed | 0 | none |
| Repeatable read | 0 | none |
| Serializable | 1 | one transaction failed with \`40001 could not serialize access due to read/write dependencies among transactions\` |

Read committed and repeatable read both let the anomaly happen. Only serializable stopped it, by aborting one transaction.

### Retries

The PostgreSQL documentation says applications using repeatable read or serializable must be prepared to retry transactions after serialization failures, from the beginning. A retry helper:

\`\`\`go
func withSerializableRetry(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	const maxAttempts = 5
	var err error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		err = runTx(ctx, db, fn)
		if err == nil || !isRetryable(err) {
			return err
		}
		// small backoff before retrying the whole transaction
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(time.Duration(attempt) * 10 * time.Millisecond):
		}
	}
	return fmt.Errorf("transaction failed after %d attempts: %w", maxAttempts, err)
}

func runTx(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func isRetryable(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code == "40001" || pgErr.Code == "40P01" // serialization failure, deadlock
	}
	return false
}
\`\`\`

Two rules for retries:

- **Retry the whole transaction**, including the reads, because the decision was based on data that may have changed.
- **The function must be safe to run more than once.** Do not send emails or call external services inside the transaction function; do that after a successful commit.

Deadlocks (\`40P01\`) can also be retried, but frequent deadlocks usually mean transactions lock rows in different orders. Locking rows in a consistent order reduces them.

---

## 8. Concurrency control: row locks, optimistic locking and check-then-act

### \`SELECT ... FOR UPDATE\`

\`FOR UPDATE\` locks the selected rows as if for update, so other transactions cannot lock, modify or delete them until the current transaction ends. A concurrent \`SELECT FOR UPDATE\` on the same row waits, and then locks and returns the updated row, or no row if it was deleted. In repeatable read or serializable, it raises an error if the row changed since the transaction started.

Measured on this machine: two concurrent transactions each read a balance of 100, subtracted 30 and wrote the result back. Without a lock, the final balance was **70**: one withdrawal was lost. With \`SELECT ... FOR UPDATE\`, the second transaction waited for the first to commit and then read 70, and the final balance was **40**.

\`\`\`go
var balance int64
if err := tx.QueryRowContext(ctx,
	"SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", id).Scan(&balance); err != nil {
	return err
}
\`\`\`

The lock is held until commit or rollback, which is another reason to keep transactions short.

### \`SKIP LOCKED\` for queues

\`NOWAIT\` makes the statement fail instead of waiting if a row cannot be locked immediately. \`SKIP LOCKED\` skips rows that are locked by others. The PostgreSQL documentation says skipping locked rows gives an inconsistent view, so it is not for general queries, but it is useful for multiple consumers of a queue-like table.

Measured: with 4 pending jobs, worker 1 locked job 1 with \`FOR UPDATE SKIP LOCKED\`, and worker 2 got job 2 instead of waiting. A plain \`FOR UPDATE\` for the first pending job waited until its 300 ms deadline while job 1 was locked.

EduNex uses exactly this pattern in \`FetchPendingJob\` (chapter 15).

### Optimistic locking with a version column

Instead of locking, store a version and update only if it has not changed:

\`\`\`sql
UPDATE documents
SET body = $1, version = version + 1
WHERE id = $2 AND version = $3;
\`\`\`

If \`RowsAffected\` is 0, someone else updated the row first, and the caller can reload and retry or return a conflict. Measured: writer A updated with the version it read (\`RowsAffected = 1\`), and writer B, holding the same old version, got \`RowsAffected = 0\`. Optimistic locking works well when conflicts are rare, because readers and writers do not block each other. Under heavy contention it wastes work on retries.

An atomic update can avoid the read entirely: \`UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1\`, and check \`RowsAffected\`.

### Check-then-act and unique indexes

Checking whether an email exists and then inserting it is a check-then-act race, the same point made in Q16. Measured: 8 concurrent goroutines each checked that \`a@example.com\` did not exist, waited until all had checked, and then inserted. One insert succeeded and the other 7 failed with \`23505 duplicate key value violates unique constraint\`. The unique index is the guarantee; the lookup is only an early, friendly answer. The repository should translate \`23505\` into a domain conflict error.

---
## 9. GORM: the model and the traps

GORM is a full ORM. You describe tables with Go structs and tags, and GORM builds the SQL. It runs on top of \`database/sql\`: \`db.DB()\` returns the underlying \`*sql.DB\`, which is where you configure the pool.

\`\`\`go
db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
sqlDB, err := db.DB()
sqlDB.SetMaxOpenConns(20)
\`\`\`

The PostgreSQL driver for GORM uses pgx. The GORM docs note that pgx enables a prepared statement cache by default, and show \`PreferSimpleProtocol: true\` to disable implicit prepared statements, which is relevant behind transaction-mode poolers.

Versions used in this chapter: GORM v1.31.2 (the latest release, June 2026) and \`gorm.io/driver/postgres\` v1.6.3. EduNex uses GORM v1.31.1 and driver v1.6.0.

### Models and conventions

A model is a struct. GORM maps \`ID\` to the primary key, pluralizes the struct name for the table, and maps field names to snake_case columns. \`gorm.Model\` adds \`ID\`, \`CreatedAt\`, \`UpdatedAt\` and \`DeletedAt\`. Tags such as \`gorm:"uniqueIndex"\` or \`gorm:"type:uuid"\` control the schema. EduNex keeps separate model structs in \`internal/infra/postgres/models\` with \`ToDomain\` and \`FromDomain...\` conversions, so GORM tags do not leak into the domain.

### Context

Use \`db.WithContext(ctx)\` so queries are canceled with the request. EduNex does this in every repository method.

### Hooks

Hooks are methods on the model, such as \`BeforeCreate\`, \`AfterCreate\`, \`BeforeSave\`, \`BeforeUpdate\` and \`BeforeDelete\`. If a hook returns an error, GORM stops and rolls back the current transaction. They are convenient for defaults, but hidden behavior in hooks makes queries harder to follow, so keep them simple. In a small test, a \`BeforeCreate\` hook filled an empty \`Name\` with \`"anonymous"\`.

### \`Preload\` versus \`Joins\`, and the N+1 problem

The N+1 problem: load a list of N parents, then run one query per parent to load its children, for N+1 queries in total.

- **\`Preload\`** loads associations with separate queries. For a has-many, it runs one query for the parents and one \`WHERE parent_id IN (...)\` for the children.
- **\`Joins\`** (join preload) loads a \`belongs to\` or \`has one\` association in the same query with a \`LEFT JOIN\`.

Measured with 5 authors and 3 books each, counting statements through a custom GORM logger:

| Approach | Queries |
|---|---|
| Loop: load authors, then books for each author | 6 |
| \`Preload("Books")\` | 2 (\`SELECT * FROM "authors"\`, then \`SELECT * FROM "books" WHERE "books"."author_id" IN (1,2,3,4,5)\`) |

For a belongs-to association, \`Joins("Author")\` produced a single \`LEFT JOIN\` query, while \`Preload("Author")\` produced 2 queries. \`Joins\` is efficient for many-to-one associations; \`Preload\` is the usual choice for one-to-many and many-to-many, where a join would repeat parent columns for every child.

To find N+1 problems, turn on the GORM logger or look at \`pg_stat_statements\` and check whether the same query repeats once per row.

### \`Save\` versus \`Updates\`, and zero values

This is one of the most common GORM interview traps.

- **\`Updates\` with a struct** updates only non-zero fields. \`false\`, \`0\` and \`""\` are skipped.
- **\`Updates\` with a map** updates every key, including zero values.
- **\`Save\`** saves all fields, including zero values. It is also an upsert: without a primary key it creates; with a primary key it updates all fields, and if no row was affected it falls back to creating the row.

Measured on this machine with GORM v1.31.2:

| Call | SQL | Result |
|---|---|---|
| \`Updates(GUser{Name: "ana2", Active: false})\` | \`UPDATE "g_users" SET "name"='ana2' WHERE id = 1\` | \`active\` stayed \`true\` |
| \`Save(&GUser{ID: 1, ..., Active: false})\` | \`UPDATE "g_users" SET "name"='ana3',"age"=31,"active"=false,...\` | \`active\` became \`false\` |
| \`Updates(map[string]any{"active": false})\` | \`UPDATE "g_users" SET "active"=false WHERE id = 1\` | \`active\` became \`false\` |
| \`Save(&GUser{ID: 999, ...})\` for a missing id | \`UPDATE ... WHERE "id" = 999\`, then \`INSERT ... ON CONFLICT ("id") DO UPDATE ...\` | a new row with id 999 was created, no error |

So \`Save\` on a missing primary key silently creates the row. The GORM docs recommend \`Select("*").Updates(...)\` if you want to update all fields but not create. The docs also say \`Save\` was intentionally removed from the Generics API.

EduNex avoids the zero-value trap in updates by building a \`map[string]interface{}\` and adding only non-empty fields. The trade-off is that it cannot set a field to an empty value.

### Soft delete

If the model has a \`gorm.DeletedAt\` field, \`Delete\` runs an \`UPDATE\` that sets \`deleted_at\`, and normal queries add \`deleted_at IS NULL\`. \`Unscoped()\` includes or permanently deletes soft-deleted rows. Measured: after a soft delete, \`Count\` returned 0, \`Unscoped\` count returned 1, and creating a new row with the same unique email failed with \`23505\`, because the soft-deleted row still occupies the unique index. The GORM docs suggest the \`gorm.io/plugin/soft_delete\` plugin with a unix timestamp or flag for unique indexes that include the deletion marker.

### Transactions: \`Transaction(fn)\` and nested savepoints

\`\`\`go
err := db.Transaction(func(tx *gorm.DB) error {
	if err := tx.Create(&order).Error; err != nil {
		return err // rollback
	}
	return tx.Model(&product).Update("stock", gorm.Expr("stock - ?", order.Qty)).Error
}) // nil commits
\`\`\`

\`Transaction\` commits when the function returns nil, rolls back when it returns an error, and rolls back on panic. Inside, use \`tx\`, not \`db\`.

If \`Transaction\` is called on a \`*gorm.DB\` that is already in a transaction, GORM creates a **savepoint** instead of a new transaction, unless \`DisableNestedTransaction\` is set. GORM v1.26.0 changed nested transactions to generate unique savepoint names. Measured: when the inner function returned an error, GORM ran \`ROLLBACK TO SAVEPOINT\`, which undid only the inner insert. But if the outer function ignores the inner error and returns nil, the outer transaction commits, without the inner changes. If the outer function returns the inner error, everything is rolled back. Treat the error from a nested \`Transaction\` like any other error.

### Default transactions, \`SkipDefaultTransaction\` and \`PrepareStmt\`

By default, GORM wraps each write (create, update, delete) in a transaction, so that hooks and association writes are atomic. The server log on this machine showed \`begin\`, the \`INSERT\`, and \`commit\` for a single \`Create\`. With \`SkipDefaultTransaction: true\`, only the \`INSERT\` was sent. The GORM docs claim about 30% performance improvement from disabling it, but you lose that atomicity for writes with hooks or associations.

\`PrepareStmt: true\` makes GORM cache prepared statements. Remember that prepared statements are per connection, which matters with transaction-mode poolers.

### Errors: \`ErrRecordNotFound\` and \`TranslateError\`

\`gorm.ErrRecordNotFound\` is returned by \`First\`, \`Take\` and \`Last\`. Measured: \`First\` and \`Take\` on a missing row returned \`record not found\`, but \`Find\`, \`Raw(...).Scan(...)\` and \`Update\` on a missing row returned no error and \`RowsAffected = 0\`. For updates and deletes, check \`RowsAffected\` to detect a missing row, as EduNex does in \`UpdateLessonPlan\` and \`UpdateRole\`.

\`TranslateError: true\` makes GORM translate driver errors into its own errors, such as \`gorm.ErrDuplicatedKey\` for \`23505\` and \`gorm.ErrForeignKeyViolated\` for \`23503\`. As covered in Q16, until \`gorm.io/driver/postgres\` v1.6.1 the translated error replaced the original \`*pgconn.PgError\`; since v1.6.2 it wraps both, so \`errors.As\` can still reach the \`PgError\` and its \`ConstraintName\`. EduNex uses driver v1.6.0 and does not enable \`TranslateError\`; it inspects \`*pgconn.PgError\` directly, for example checking code \`23503\` and constraint \`lesson_plans_user_id_fkey\` when inserting a lesson plan.

### Raw SQL escape hatches

GORM can run raw SQL with \`Raw\` (queries) and \`Exec\` (statements), with \`?\` placeholders. This is how you use database features that the ORM does not express well, or write complex reports. EduNex uses raw SQL for \`FOR UPDATE SKIP LOCKED\` and for an upsert with \`ON CONFLICT\`.

Locking can also be expressed with clauses: \`clause.Locking{Strength: "UPDATE"}\`. Measured SQL: \`SELECT * FROM "h_users" WHERE "h_users"."id" = 1 ORDER BY "h_users"."id" LIMIT 1 FOR UPDATE\`, and with \`Options: "SKIP LOCKED"\` the statement ended in \`FOR UPDATE SKIP LOCKED\`.

### \`AutoMigrate\` versus real migrations

\`AutoMigrate\` creates tables, missing columns, indexes and foreign keys, and changes column types in some cases, but it does **not** delete unused columns. It has no version history, no down migration, and no control over locks taken during schema changes. For production, use versioned migrations (SQL files or a migration tool) that you review, test and apply in order. \`AutoMigrate\` is fine for prototypes and tests.

---
## 10. sqlx: explicit SQL with struct scanning

sqlx is a small set of extensions on top of \`database/sql\`. Its handle types (\`sqlx.DB\`, \`sqlx.Tx\`, \`sqlx.Stmt\`) embed the standard ones, so every \`database/sql\` method still works, and all the pool, rows and transaction rules from chapters 1 to 6 apply unchanged. The latest version is v1.4.0.

### \`Get\` and \`Select\`

- \`Get(dest, query, args...)\` runs a query and scans a single row into a struct or value. If there is no row, it returns \`sql.ErrNoRows\`.
- \`Select(dest, query, args...)\` scans all rows into a slice.

Both close the rows they create. \`Select\` loads the whole result into memory, so for very large results iterate with \`Queryx\` and \`StructScan\`.

\`\`\`go
type User struct {
	ID    int64  \`db:"id"\`
	Name  string \`db:"name"\`
	Email string \`db:"email"\`
}

var u User
err := db.GetContext(ctx, &u, "SELECT id, name, email FROM users WHERE id = $1", id)

var users []User
err = db.SelectContext(ctx, &users, "SELECT id, name, email FROM users ORDER BY id")
\`\`\`

### Struct scanning

By default, sqlx maps a column to the struct field with the same name lowercased, or to the name in the \`db\` tag. Fields must be exported. Unlike \`encoding/json\`, sqlx returns an error if a column has no matching field, which catches typos and mismatched queries early. \`Unsafe()\` turns that check off. Measured: \`Get\` with an extra \`nickname\` column returned \`missing destination name nickname in *q2lab.SXUser\`, and the same query through \`Unsafe()\` returned no error. A missing row returned \`sql: no rows in result set\`.

### Named queries

\`NamedExec\` and \`NamedQuery\` use \`:name\` placeholders that refer to struct fields or map keys:

\`\`\`go
_, err := db.NamedExecContext(ctx,
	"INSERT INTO users (name, email) VALUES (:name, :email)", user)
\`\`\`

### \`In\` queries and \`Rebind\`

\`database/sql\` does not expand slices, so \`WHERE id IN (?)\` with a slice does not work directly. \`sqlx.In\` expands the placeholder for each element, and \`Rebind\` converts \`?\` to the driver's placeholder style.

\`\`\`go
query, args, err := sqlx.In("SELECT id FROM users WHERE name IN (?)", names)
if err != nil {
	return nil, err
}
query = db.Rebind(query)
err = db.SelectContext(ctx, &ids, query, args...)
\`\`\`

Measured: \`sqlx.In\` turned \`IN (?)\` into \`IN (?, ?)\`, and \`Rebind\` on a \`"pgx"\` driver turned it into \`IN ($1, $2)\`. sqlx knows the \`pgx\` driver name and treats it as a dollar-placeholder driver. Sending \`?\` directly to pgx failed with \`ERROR: syntax error at end of input (SQLSTATE 42601)\`.

PostgreSQL also accepts arrays: \`WHERE name = ANY($1)\` with a slice through pgx avoids expanding placeholders.

### What sqlx does not do

sqlx does not generate SQL, manage associations or run migrations. You write the SQL, so you can read the query plan with \`EXPLAIN\` for exactly the statement that runs. The cost is more code for simple CRUD.

---

## 11. pgx: the driver, and native pgx versus \`database/sql\`

pgx is a pure Go PostgreSQL driver and toolkit. It has two ways to use it:

1. **Through \`database/sql\`**, with the \`stdlib\` adapter: \`sql.Open("pgx", dsn)\`. This is what GORM's PostgreSQL driver uses, and what sqlx uses when opened with \`"pgx"\`.
2. **Natively**, with \`pgx.Conn\` or \`pgxpool.Pool\`. This exposes PostgreSQL features such as \`LISTEN\`/\`NOTIFY\`, \`COPY\`, batch queries and PostgreSQL types, and can scan rows into structs with helpers such as \`pgx.CollectRows\` and \`pgx.RowToStructByName\`.

\`pgxpool\` has its own pool settings, with different defaults from \`database/sql\`: \`MaxConns\` defaults to the greater of 4 or \`runtime.NumCPU()\`, \`MaxConnLifetime\` to 1 hour and \`MaxConnIdleTime\` to 30 minutes. Do not confuse them with the \`database/sql\` defaults.

pgx prepares statements automatically and caches them per connection. As of Go 1.27, \`database/sql\` lets drivers implement their own scanning through \`driver.RowsColumnScanner\`, so PostgreSQL types such as arrays can be scanned directly into Go slices even through \`database/sql\`.

Version note: the latest pgx v5 release is v5.14.1 (December 26, 2026), which fixes a SQL injection issue in the non-default simple protocol. EduNex uses pgx v5.7.4 through GORM.

Misael's other public Go backends use pgx natively with \`pgxpool\` (\`tasks-api\`, \`nano-link-backend\`, \`my-budget-planner-backend\`, \`go-rest-api\`), and \`go-movies-backend\` uses \`database/sql\` with the pgx v4 stdlib driver. So he can compare GORM with pgx from his own code, not only with sqlx.

---

## 12. Choosing between GORM, sqlx and pgx

There is no universal winner. The choice depends on the team, the queries and how much control you need.

| Criterion | GORM | sqlx | pgx native |
|---|---|---|---|
| SQL | Generated from structs and method chains | Written by hand | Written by hand |
| CRUD speed | Fast to write | More code | More code |
| Complex queries and reports | Possible, often with raw SQL | Natural | Natural |
| Seeing the exact SQL | Need the logger or \`ToSQL\` | Always visible | Always visible |
| Associations | \`Preload\`, \`Joins\`, association API | Manual joins | Manual joins |
| PostgreSQL features | Through raw SQL or clauses | Through SQL | Direct API (\`COPY\`, \`LISTEN\`, batch) |
| Typical risks | Hidden queries, N+1, zero-value updates | Manual scanning mistakes | Manual scanning mistakes, pgx-specific API |

A reasonable position in an interview:

- **GORM** is a good fit when most operations are CRUD, the team wants to move fast, and you accept the discipline of checking generated SQL.
- **sqlx** is a good fit when queries are complex, performance matters, or you want SQL to be explicit and reviewable, while still scanning into structs.
- **pgx native** is a good fit when you want PostgreSQL-specific features or the lowest overhead, and you do not need \`database/sql\` portability.
- **Mixing is normal**: use GORM for simple repositories and raw SQL or sqlx for reports. GORM's \`Raw\` already allows this inside one project.

Tools such as sqlc, which generates type-safe Go from SQL, are another option, but they are outside this question.

---

## 13. Testing database code

### Real PostgreSQL versus mocks

Mocks such as \`go-sqlmock\` check that your code sends expected SQL and returns canned rows. They do not run PostgreSQL, so they cannot catch SQL syntax errors, constraint behavior, isolation anomalies, \`FOR UPDATE\` behavior, or differences in how GORM generates SQL. For repository tests, a real PostgreSQL is more reliable:

- a local PostgreSQL or a Docker container;
- **Testcontainers for Go**, which starts a PostgreSQL container from the test and removes it afterwards.

Apply the same migrations the application uses, so tests run against the real schema, including unique indexes and foreign keys.

### What to test

- Mapping of not found to the domain error.
- Unique and foreign key violations translated to conflict or not found errors.
- Transactions: a failure in the middle leaves no partial changes.
- Concurrency: two workers claiming jobs with \`SKIP LOCKED\`, or concurrent inserts of the same unique value.
- Pool behavior, if you rely on limits: leaked rows or transactions.

The measurements in this course were produced this way, against a local PostgreSQL 17.

---
## 14. Where transactions belong in a hexagonal design

In a hexagonal architecture, the use case (service) contains the business flow, and repositories are adapters behind ports. A transaction that spans several repositories is part of the business flow, so **the use case owns the transaction**: it decides where it starts and ends. The repositories should not each open their own transaction if their changes must be atomic together.

The difficulty is that the use case should not depend on \`*sql.Tx\` or \`*gorm.DB\`. Common solutions:

### Unit of work

A port that runs a function inside a transaction and gives it repositories bound to that transaction:

\`\`\`go
type Repositories interface {
	Orders() OrderRepository
	Accounts() AccountRepository
}

type UnitOfWork interface {
	Do(ctx context.Context, fn func(Repositories) error) error
}
\`\`\`

The use case calls \`uow.Do\`, and the adapter begins the transaction, builds repositories that use \`tx\`, commits if \`fn\` returns nil and rolls back otherwise:

\`\`\`go
func (s *TransferService) Transfer(ctx context.Context, from, to int64, amount int64) error {
	return s.uow.Do(ctx, func(r Repositories) error {
		if err := r.Accounts().Debit(ctx, from, amount); err != nil {
			return err
		}
		return r.Accounts().Credit(ctx, to, amount)
	})
}
\`\`\`

### Transaction passed through context

The transaction is stored in the context, and repositories use it if present, otherwise the pool. It keeps method signatures unchanged, but hides a dependency, and it is easy to forget that a repository call is part of a transaction. Use it carefully.

### Repository factory or \`WithTx\`

Each repository can return a copy bound to a transaction, for example \`repo.WithTx(tx)\`, and the unit of work builds those copies.

This connects to Q16: the layers stay separate, and database details such as \`*sql.Tx\` stay in the infrastructure adapters. In a queue worker, the same idea applies: claiming a job and updating its status should be atomic, and the worker decides the transaction boundary.

---

## 15. Bridge to your experience: GORM in EduNex

The following points were checked in the public repository \`github.com/misalima/edunex-backend\` on \`main\` (commit \`ee37f1a\`). The auth microservice at DIT/IFAL is not public, so describe it from memory and do not invent code details.

### Opening the database and the pool

\`internal/infra/postgres/init.go\` opens GORM with the PostgreSQL driver, sets a logger that logs every query at info level, and configures the pool through the underlying \`*sql.DB\`:

\`\`\`go
sqlDB.SetMaxIdleConns(5)
sqlDB.SetMaxOpenConns(20)
sqlDB.SetConnMaxLifetime(30 * time.Minute)
\`\`\`

\`cmd/app/main.go\` calls \`InitDB\`, gets the \`*sql.DB\`, and closes it during graceful shutdown after stopping the job manager and shutting down the HTTP server. \`SetConnMaxIdleTime\` is not set. These are good, concrete details to mention: you configured the pool explicitly instead of leaving the defaults.

Possible improvements, as trade-offs: \`MaxIdleConns\` of 5 is below \`MaxOpenConns\` of 20, so bursts above 5 concurrent queries can cause connection churn (chapter 3). Logging every query at info level is useful in development but noisy in production. The schema is created by \`config/postgres/init.sql\` in Docker Compose, not by \`AutoMigrate\`.

### Transactions and the job queue

\`analysis_job_repository.go\` uses \`db.Transaction(func(tx *gorm.DB) error {...})\` in several places:

- \`FetchPendingJob\` selects one pending job with raw SQL ending in \`FOR UPDATE SKIP LOCKED\`, then marks it as processing in the same transaction. This is the queue pattern from chapter 8.
- \`FetchPendingJobByID\` does the same for a specific job.
- \`MarkJobFailed\` reads the job, increments attempts and decides between retry and final failure in one transaction. It reads with \`First\` without \`FOR UPDATE\`; if two workers handle the same job at the same time, they can read the same attempt count, and one increment is lost.
- \`SaveAnalysisAndMarkDone\` deletes any previous analysis, inserts the new one and marks the job done in one transaction, so the result and the job status cannot disagree.

The \`SKIP LOCKED\` lock lasts only for the claim transaction. After the commit, the job is protected only by its \`processing\` status. If a worker crashes, that status would leave the job stuck, so \`CleanupStaleProcessingJobs\` sets jobs back to \`pending\` and clears \`started_at\` when \`status = 'processing'\` and \`started_at\` is older than 30 minutes (the default \`StaleThreshold\`). It does not increment \`attempts\`. In \`internal/infra/queue/job_manager.go\`, this cleanup runs only once, in \`Start\`, before that job manager starts its own workers; \`pollFallback\` does not run it. The cleanup cannot tell a crashed worker from a slow one: if another instance shares the database and starts more than 30 minutes after a job began, the cleanup returns it to \`pending\` without stopping the original worker, and another worker can claim it. The queue therefore delivers jobs at least once, not exactly once. The flip side is that a single long-running instance does not recover a stuck job until the next start.

\`SaveAnalysisAndMarkDone\` keeps a single stored result per lesson plan: it deletes the previous analysis and inserts the new one, and \`lesson_plan_id\` is unique in \`lesson_plan_analyses\`. Running the job twice therefore does not create duplicate analyses, although every execution repeats the AI call. If two executions succeed one after the other, the second replaces the analysis saved by the first.

The interview takeaway: **claim with \`SKIP LOCKED\` + lease by status + stale timeout = at-least-once, so the handler must be idempotent.**

### Updates, upserts and errors

- Updates use maps, adding only non-empty fields, which avoids GORM's zero-value behavior for struct updates.
- \`UpsertUser\` uses \`clause.OnConflict\` on \`id\`.
- Not found is detected with \`errors.Is(err, gorm.ErrRecordNotFound)\` after \`First\` in the user, lesson plan and analysis repositories, and with \`RowsAffected == 0\` after updates.
- Foreign key violations are detected with \`errors.As\` on \`*pgconn.PgError\`, checking code \`23503\` and the constraint name.

### Points to fix before you mention them in an interview

1. **\`UpsertAnalysisJob\` can return an ID that does not exist.** When a job for the lesson plan already exists with status \`done\` or \`failed\`, the \`ON CONFLICT ... DO UPDATE\` updates the existing row but keeps its original \`id\`. The function generates a new \`jobID\`, sees \`RowsAffected == 1\` and returns the new ID. Reproduced on this machine with the same SQL: the first enqueue returned the stored ID, but re-enqueueing after \`done\` returned a new ID that was not in the table. The handler returns that ID in the 202 response, and the worker tries to claim it by ID, finds nothing, and leaves the job for the polling fallback. A fix is to add \`RETURNING id\` and scan the stored ID.
2. **Dead \`ErrRecordNotFound\` checks after \`Scan\`.** \`FetchPendingJob\` and \`FetchPendingJobByID\` check \`err == gorm.ErrRecordNotFound\` after \`Raw(...).Scan(...)\`. \`Scan\` does not return that error when no row matches; it returns nil with \`RowsAffected = 0\` (measured). The code still works because it checks \`job.ID != uuid.Nil\`, but the error check is misleading. Use \`RowsAffected\`, or compare with \`errors.Is\` where the error can occur.

3. **A late worker can overwrite the result or status of a reclaimed job.** The final update in \`SaveAnalysisAndMarkDone\` is \`WHERE id = ?\`, and \`MarkJobDone\` and \`MarkJobFailed\` also identify the job only by its ID. None of them checks which claim the worker holds. If worker A is still running when the cleanup requeues its job and worker B claims it, A can mark the job \`done\` while B is still processing it, or replace B's analysis if A finishes after B. If A fails late, \`MarkJobFailed\` can change a \`done\` job back to \`pending\` or \`failed\`.

   **Fix:** add a fencing token, a \`claim_version\` column that both claim functions increment, returning the new value to the worker. Pass that value to every completion function. In \`SaveAnalysisAndMarkDone\`, update the job first, in the same transaction:

   \`\`\`sql
   UPDATE analysis_jobs
   SET status = 'done', finished_at = now(), error_message = NULL
   WHERE id = $1 AND status = 'processing' AND claim_version = $2;
   \`\`\`

   If \`RowsAffected\` is 0, roll back and discard the result without calling \`MarkJobFailed\`; otherwise replace the analysis and commit. Do not reset \`claim_version\` when re-enqueueing a job. Checking only \`status = 'processing'\` is not enough, because the reclaimed job is also \`processing\`. The existing \`attempts\` column cannot serve as this token either, because claiming a job does not change it.

---

## 16. How to answer Q2 in an interview

When the interviewer asks: *"When accessing PostgreSQL in Go, how do you decide between GORM and sqlx, and how do you handle database connection pooling and transactions?"*, aim for about 90 seconds with four parts:

1. **Choice with criteria.** GORM speeds up CRUD and associations, but generated SQL can hide extra queries such as N+1, and has traps such as zero values in \`Updates\`. sqlx keeps SQL explicit and still scans into structs with \`Get\` and \`Select\`, which makes optimization and reading plans easier. Mention pgx as the driver underneath, and that mixing is fine.
2. **Pool.** \`*sql.DB\` is a pool. Configure \`SetMaxOpenConns\`, \`SetMaxIdleConns\`, \`SetConnMaxLifetime\` and \`SetConnMaxIdleTime\`, size the pool against \`max_connections\` and the number of instances, and watch \`WaitCount\` and \`WaitDuration\`.
3. **Leaks.** Close rows, check \`rows.Err\`, and always finish transactions with commit or rollback, usually with \`defer tx.Rollback()\`.
4. **Transactions.** Use \`BeginTx\` with the request context, use \`tx\` inside the transaction, let the use case own the boundary, and know isolation levels, \`FOR UPDATE\`, optimistic locking and retries on serialization failures.

### Example spoken answer

> "I choose between GORM and sqlx based on the kind of queries and how much control I need. GORM is very productive for CRUD and associations, and I've used it in EduNex and in an auth microservice. But I keep an eye on the SQL it generates, because it can hide N+1 queries or extra queries, and it has traps like Updates ignoring zero values in a struct. sqlx doesn't generate SQL, so I write the query myself and still scan directly into structs with Get and Select, which makes it easier to optimize and to read the execution plan. Under both of them I use pgx as the driver.
>
> For pooling, I remember that sql.DB is a pool, not a single connection. I set MaxOpenConns so the application can't exhaust the Postgres connections, considering the number of instances and workers, and I set MaxIdleConns, ConnMaxLifetime and ConnMaxIdleTime to control reuse and recycling. I watch DBStats, especially WaitCount and WaitDuration, to see if the pool is too small or connections are being held.
>
> To avoid leaks, I always close rows with defer and check rows.Err, and after Begin I defer a rollback, so every error path releases the connection.
>
> For transactions, I use BeginTx with the request context, and I pass the transaction explicitly, for example with a unit of work owned by the use case, so all repositories in the operation use the same transaction. I use tx inside it, never db. I know the default isolation in Postgres is read committed, and for concurrent updates I use SELECT FOR UPDATE, optimistic locking with a version column, or serializable with retries on serialization failures."

### Connecting to your experience

You can add: "In EduNex, I open GORM with the pgx driver and configure the pool with 20 max open connections, 5 idle and a 30 minute lifetime. The job queue claims jobs inside a GORM transaction with SELECT FOR UPDATE SKIP LOCKED, and saving the analysis and marking the job done happen in the same transaction." If you mention the upsert ID issue, fix it first.

### Common interviewer traps

- Saying \`sql.Open\` opens a connection.
- Sending \`BEGIN\` with \`db.Exec\`.
- Using \`db\` instead of \`tx\` inside a transaction.
- Forgetting \`rows.Close\` or \`rows.Err\`.
- Saying \`Updates\` with a struct updates zero values.
- Saying repeatable read prevents write skew in PostgreSQL.
- Trusting a check-then-insert instead of a unique index.

---`,
  sources: [
    {
      "title": "Package database/sql",
      "author": "The Go Team",
      "url": "https://pkg.go.dev/database/sql",
      "type": "doc"
    },
    {
      "title": "Accessing relational databases: Managing connections",
      "author": "The Go Team",
      "url": "https://go.dev/doc/database/manage-connections",
      "type": "doc"
    },
    {
      "title": "Accessing relational databases: Executing transactions",
      "author": "The Go Team",
      "url": "https://go.dev/doc/database/execute-transactions",
      "type": "doc"
    },
    {
      "title": "Accessing relational databases: Canceling in-progress operations",
      "author": "The Go Team",
      "url": "https://go.dev/doc/database/cancel-operations",
      "type": "doc"
    },
    {
      "title": "Accessing relational databases: Using prepared statements",
      "author": "The Go Team",
      "url": "https://go.dev/doc/database/prepared-statements",
      "type": "doc"
    },
    {
      "title": "Go 1.8 Release Notes (database/sql context support)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.8",
      "type": "doc"
    },
    {
      "title": "Go 1.15 Release Notes (SetConnMaxIdleTime)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.15",
      "type": "doc"
    },
    {
      "title": "Go 1.27 Release Notes (driver.RowsColumnScanner)",
      "author": "The Go Team",
      "url": "https://go.dev/doc/go1.27",
      "type": "doc"
    },
    {
      "title": "Configuring sql.DB for Better Performance",
      "author": "Alex Edwards",
      "url": "https://www.alexedwards.net/blog/configuring-sqldb",
      "type": "article"
    },
    {
      "title": "How to Manage Connections Efficiently in Postgres, or Any Database",
      "author": "Brandur Leach",
      "url": "https://brandur.org/postgres-connections",
      "type": "article"
    },
    {
      "title": "GORM: Transactions",
      "author": "GORM",
      "url": "https://gorm.io/docs/transactions.html",
      "type": "doc"
    },
    {
      "title": "GORM: Update (Save, Updates and zero values)",
      "author": "GORM",
      "url": "https://gorm.io/docs/update.html",
      "type": "doc"
    },
    {
      "title": "GORM: Delete and Soft Delete",
      "author": "GORM",
      "url": "https://gorm.io/docs/delete.html",
      "type": "doc"
    },
    {
      "title": "GORM: Preloading",
      "author": "GORM",
      "url": "https://gorm.io/docs/preload.html",
      "type": "doc"
    },
    {
      "title": "GORM: Performance (SkipDefaultTransaction, PrepareStmt)",
      "author": "GORM",
      "url": "https://gorm.io/docs/performance.html",
      "type": "doc"
    },
    {
      "title": "GORM: Error Handling (ErrRecordNotFound, TranslateError)",
      "author": "GORM",
      "url": "https://gorm.io/docs/error_handling.html",
      "type": "doc"
    },
    {
      "title": "GORM: Migration (AutoMigrate)",
      "author": "GORM",
      "url": "https://gorm.io/docs/migration.html",
      "type": "doc"
    },
    {
      "title": "GORM: Connecting to the Database and Connection Pool",
      "author": "GORM",
      "url": "https://gorm.io/docs/connecting_to_the_database.html",
      "type": "doc"
    },
    {
      "title": "GORM: Advanced Query (Locking clauses)",
      "author": "GORM",
      "url": "https://gorm.io/docs/advanced_query.html",
      "type": "doc"
    },
    {
      "title": "GORM releases",
      "author": "GORM",
      "url": "https://github.com/go-gorm/gorm/releases",
      "type": "doc"
    },
    {
      "title": "Illustrated Guide to SQLX",
      "author": "Jason Moiron",
      "url": "https://jmoiron.github.io/sqlx/",
      "type": "doc"
    },
    {
      "title": "sqlx README",
      "author": "Jason Moiron",
      "url": "https://github.com/jmoiron/sqlx",
      "type": "doc"
    },
    {
      "title": "pgx README",
      "author": "Jack Christensen",
      "url": "https://github.com/jackc/pgx",
      "type": "doc"
    },
    {
      "title": "Package pgx/v5 (prepared statements, PgBouncer query exec modes)",
      "author": "Jack Christensen",
      "url": "https://pkg.go.dev/github.com/jackc/pgx/v5",
      "type": "doc"
    },
    {
      "title": "Package pgx/v5/stdlib",
      "author": "Jack Christensen",
      "url": "https://pkg.go.dev/github.com/jackc/pgx/v5/stdlib",
      "type": "doc"
    },
    {
      "title": "Package pgx/v5/pgxpool",
      "author": "Jack Christensen",
      "url": "https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool",
      "type": "doc"
    },
    {
      "title": "pgx CHANGELOG",
      "author": "Jack Christensen",
      "url": "https://github.com/jackc/pgx/blob/master/CHANGELOG.md",
      "type": "doc"
    },
    {
      "title": "PostgreSQL: Transaction Isolation",
      "author": "PostgreSQL Global Development Group",
      "url": "https://www.postgresql.org/docs/current/transaction-iso.html",
      "type": "doc"
    },
    {
      "title": "PostgreSQL: Explicit Locking",
      "author": "PostgreSQL Global Development Group",
      "url": "https://www.postgresql.org/docs/current/explicit-locking.html",
      "type": "doc"
    },
    {
      "title": "PostgreSQL: SELECT (locking clauses, SKIP LOCKED)",
      "author": "PostgreSQL Global Development Group",
      "url": "https://www.postgresql.org/docs/current/sql-select.html",
      "type": "doc"
    },
    {
      "title": "PostgreSQL: Connection Settings (max_connections)",
      "author": "PostgreSQL Global Development Group",
      "url": "https://www.postgresql.org/docs/current/runtime-config-connection.html",
      "type": "doc"
    },
    {
      "title": "PgBouncer: Features and pooling modes",
      "author": "PgBouncer",
      "url": "https://www.pgbouncer.org/features.html",
      "type": "doc"
    },
    {
      "title": "PgBouncer: Configuration (max_prepared_statements)",
      "author": "PgBouncer",
      "url": "https://www.pgbouncer.org/config.html",
      "type": "doc"
    },
    {
      "title": "Testcontainers for Go: PostgreSQL module",
      "author": "Testcontainers",
      "url": "https://golang.testcontainers.org/modules/postgres/",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "GopherCon 2014 Building Database Applications with Database/SQL by Baron Schwartz",
      "channel": "Confreaks",
      "url": "https://www.youtube.com/watch?v=m879N2rzn2g",
      "duration": "37:14"
    },
    {
      "title": "GopherCon 2020: A Journey to Postgres Productivity with Go - Johan Brandhorst-Satzkorn",
      "channel": "Gopher Academy",
      "url": "https://www.youtube.com/watch?v=AgHdVPSty7k",
      "duration": "47:09"
    },
    {
      "title": "PGConf NYC 2022 Understanding Transaction Isolation for App Developers by Chandra Sekhar Pathivada",
      "channel": "United States PostgreSQL Association",
      "url": "https://www.youtube.com/watch?v=uJpKJulnLyY",
      "duration": "28:26"
    },
    {
      "title": "Understanding Locking and Concurrency in PostgreSQL",
      "channel": "PGConf India",
      "url": "https://www.youtube.com/watch?v=f2TR-e4DFJg",
      "duration": "42:10"
    }
  ],
  interviewQuestion: {
    question: "When accessing PostgreSQL in Go, how do you decide between GORM and sqlx, and how do you handle database connection pooling and transactions?",
    tips: `- Seja honesto com critério técnico: GORM acelera muito o início e operações de CRUD simples, mas em regras complexas ou relatórios pesados o SQL gerado pode esconder armadilhas de performance e queries extras.
- O \`sqlx\` te dá controle total do SQL cru sem abrir mão de mapear direto pra struct, o que facilita muito otimizar na mão e ler o execution plan sem surpresas.
- Menciona que você configura o pool do driver nativo (\`sql.DB\`): \`SetMaxOpenConns\`, \`SetMaxIdleConns\` e \`SetConnMaxLifetime\`, pra aplicação não estourar as conexões do Postgres em picos de tráfego.
- Sobre transação: explica que em Go a transação (\`*sql.Tx\`) precisa ser passada explicitamente no contexto ou no repositório pra garantir atomicidade (commit/rollback seguro).

Note: the pool tip is correct, and you can add \`SetConnMaxIdleTime\` (Go 1.15), which closes connections that have been idle for too long. Also remember that the limit that protects PostgreSQL is the sum of the pools of all instances and workers, compared with \`max_connections\` (chapter 3). For the transaction tip, passing \`*sql.Tx\` explicitly as a parameter, or through a unit of work, is clearer than storing it in the context; both work, but a transaction hidden in the context is easier to misuse (chapter 14).`,
  },
  followUps: [
    {
      "question": "Is `*sql.DB` a connection? What happens when you call `sql.Open`?",
      "answerOutline": "- No. `*sql.DB` is a handle that manages a pool of connections and is safe for concurrent use.\n- `sql.Open` usually does not connect; it validates arguments and prepares the pool. Use `PingContext` at startup to check connectivity.\n- Create one `*sql.DB` per database and share it."
    },
    {
      "question": "What happens if you forget to close `*sql.Rows`?",
      "answerOutline": "- The connection stays checked out until the rows are closed or fully iterated.\n- With a limited pool, leaked rows exhaust it and new queries wait until their context expires.\n- Use `defer rows.Close()` and check `rows.Err()` after the loop. `QueryRow(...).Scan` closes the rows itself."
    },
    {
      "question": "Why use `defer tx.Rollback()` after `BeginTx`?",
      "answerOutline": "- It guarantees rollback and connection release on every error path and on panic.\n- After a successful `Commit`, the deferred rollback returns `sql.ErrTxDone` and does nothing.\n- A transaction that is never finished keeps its connection and stays `idle in transaction` on the server."
    },
    {
      "question": "How do you size `MaxOpenConns`?",
      "answerOutline": "- Start from the database budget: usable connections (about `max_connections` minus reserved slots) divided among all instances, workers and tools.\n- More connections are not always faster; beyond what PostgreSQL can run in parallel, they add contention.\n- Watch `WaitCount` and `WaitDuration` in `DBStats` and adjust with measurements."
    },
    {
      "question": "What is the difference between `SetConnMaxLifetime` and `SetConnMaxIdleTime`?",
      "answerOutline": "- `SetConnMaxLifetime` (Go 1.6) closes a connection after a maximum age, even if it is used often. Useful behind load balancers.\n- `SetConnMaxIdleTime` (Go 1.15) closes a connection that has been idle for longer than the given time, so bursts can keep more idle connections without holding them forever."
    },
    {
      "question": "What happens if you call `db.Query` inside a transaction instead of `tx.Query`?",
      "answerOutline": "- It runs on another connection, outside the transaction, so it does not see the transaction's uncommitted changes.\n- If the pool is full of transactions waiting for another connection, it can deadlock."
    },
    {
      "question": "How do context cancellation and timeouts affect queries and transactions?",
      "answerOutline": "- `QueryContext` and `ExecContext` stop waiting for a pool connection or cancel the running query when the context ends; pgx forwards cancellation to PostgreSQL.\n- The context passed to `BeginTx` lives until commit or rollback; if it is canceled, `database/sql` rolls the transaction back and `Commit` fails.\n- Pass `r.Context()` down so disconnected clients release database resources."
    },
    {
      "question": "What is the default isolation level in PostgreSQL, and what anomalies can happen?",
      "answerOutline": "- Read committed: each statement sees a snapshot of data committed before it began, so nonrepeatable reads, phantoms and serialization anomalies are possible.\n- Repeatable read uses one snapshot per transaction, but still allows write skew.\n- Serializable detects dangerous dependencies and aborts one transaction with SQLSTATE `40001`."
    },
    {
      "question": "How do you handle serialization failures?",
      "answerOutline": "- Retry the whole transaction from the beginning, including its reads, with a limit and a small backoff.\n- Make the transaction function safe to run more than once, and keep side effects outside it.\n- Deadlocks (`40P01`) can also be retried; reduce them by locking rows in a consistent order."
    },
    {
      "question": "When would you use `SELECT ... FOR UPDATE` versus optimistic locking?",
      "answerOutline": "- `FOR UPDATE` locks rows until the transaction ends. Good when conflicts are likely, but it makes others wait and needs short transactions.\n- Optimistic locking updates only if a version column still has the value that was read; `RowsAffected = 0` means a conflict. Good when conflicts are rare.\n- `SKIP LOCKED` is for queue consumers that should take the next unlocked row."
    },
    {
      "question": "Your service checks if an email exists before inserting. Is that enough?",
      "answerOutline": "- No. Concurrent requests can all see that it does not exist and then insert.\n- A unique index is the guarantee; the losing inserts fail with `23505`, which the repository translates into a conflict error."
    },
    {
      "question": "What is the difference between `Save` and `Updates` in GORM?",
      "answerOutline": "- `Updates` with a struct skips zero values such as `false`, `0` and `\"\"`; use a map or `Select` to include them.\n- `Save` writes all fields, and if the primary key is set but no row matches, it creates the row.\n- `Save` was removed from the Generics API."
    },
    {
      "question": "What is the N+1 problem, and how do `Preload` and `Joins` help?",
      "answerOutline": "- N+1 is one query for a list plus one query per item to load its association.\n- `Preload` loads associations with a second query using `IN`, so 2 queries instead of N+1.\n- `Joins` loads `belongs to` or `has one` associations in the same query with a `LEFT JOIN`.\n- Find it with the GORM logger or `pg_stat_statements`."
    },
    {
      "question": "When does GORM return `ErrRecordNotFound`?",
      "answerOutline": "- Only `First`, `Take` and `Last` return it.\n- `Find`, `Scan`, `Updates` and `Delete` do not; check `RowsAffected` instead."
    },
    {
      "question": "How does PgBouncer affect a Go application?",
      "answerOutline": "- In transaction pooling, session features such as `SET`, `LISTEN`, SQL `PREPARE` and session advisory locks do not work.\n- pgx caches prepared statements; use a compatible query exec mode such as `QueryExecModeExec`, or enable `max_prepared_statements` in PgBouncer.\n- A `LISTEN` connection, like the one in EduNex, needs a direct connection or session pooling."
    },
    {
      "question": "Where should a transaction start and end in a hexagonal architecture?",
      "answerOutline": "- In the use case, because it defines which operations must be atomic together.\n- Use a unit of work or repository copies bound to the transaction, so the use case does not depend on `*sql.Tx` or `*gorm.DB`.\n- Storing the transaction in the context works but hides the dependency."
    },
    {
      "question": "What happens if a worker is slower than the stale timeout?",
      "answerOutline": "- The cleanup returns the job to `pending` based on `started_at`; it does not stop the slow worker. Another worker can claim the job, so both process it. The queue is at-least-once, and the handler must be idempotent.\n- In EduNex, the cleanup runs only when the job manager starts, with a default threshold of 30 minutes. Replacing the previous analysis in one transaction leaves a single stored result.\n- Without a fencing check, the late worker can still overwrite a newer result or change the status after another worker reclaimed the job. Increment a claim version when claiming, and require that version in every completion update.\n- Heartbeats can extend the lease of a worker that is still alive, and a processing timeout shorter than the lease limits how long a worker keeps running."
    }
  ],
  exercise: `## Exercise: Pool, transactions and concurrency against a real PostgreSQL

### Part 1: Pool and leaks
1. Start a local PostgreSQL and connect with \`database/sql\` and the pgx stdlib driver.
2. Set \`MaxOpenConns\` to 2, run two queries without closing their rows, and show that a third query waits until its context deadline. Print \`db.Stats()\`.
3. Fix it with \`defer rows.Close()\` and confirm the third query succeeds.

### Part 2: Transactions and isolation
1. Write a transfer with \`BeginTx\`, \`defer tx.Rollback()\` and \`tx\` methods only.
2. Reproduce the lost update with two concurrent read-modify-write transactions, then fix it with \`SELECT ... FOR UPDATE\`.
3. Reproduce write skew at read committed and repeatable read, then show the \`40001\` failure at serializable and add a retry loop.

### Part 3: GORM and sqlx
1. Compare the logged SQL of \`Updates\` with a struct, \`Updates\` with a map, and \`Save\`.
2. Count queries for loading authors and books in a loop, with \`Preload\`, and with \`Joins\` for a belongs-to association.
3. Write the same list query with sqlx \`Select\`, and an \`IN\` query with \`sqlx.In\` and \`Rebind\`.

### What "done" looks like
- You can show pool exhaustion caused by leaked rows and the recovery after closing them.
- The transfer is atomic, and the lost update disappears with \`FOR UPDATE\`.
- Serializable write skew ends with one \`40001\` error, and the retry succeeds.
- You can explain the SQL of each GORM update variant and the query counts of N+1, \`Preload\` and \`Joins\`.`,
  checklist: [
    {
      "id": "c1",
      "label": "Explain that `*sql.DB` is a pool, and which objects pin a connection: `Rows`, `Tx`, `Conn` and prepared statements"
    },
    {
      "id": "c2",
      "label": "Configure `SetMaxOpenConns`, `SetMaxIdleConns`, `SetConnMaxLifetime` and `SetConnMaxIdleTime`, and size the pool against `max_connections`, instances and PgBouncer"
    },
    {
      "id": "c3",
      "label": "Avoid leaks with `rows.Close`, `rows.Err` and `defer tx.Rollback`, and read `WaitCount` and `WaitDuration`"
    },
    {
      "id": "c4",
      "label": "Use context with queries and `BeginTx`, and explain isolation levels, serialization retries, `FOR UPDATE` and optimistic locking"
    },
    {
      "id": "c5",
      "label": "Explain GORM traps: `Save` versus `Updates`, zero values, N+1, `Preload` versus `Joins`, soft delete, nested savepoints and `ErrRecordNotFound`"
    },
    {
      "id": "c6",
      "label": "Use sqlx `Get`, `Select`, `NamedExec`, `In` and `Rebind`, and compare pgx native with `database/sql`"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q2 and connect it to your GORM code in EduNex without inventing details"
    }
  ],
  sourceQuestion: 2,
};
