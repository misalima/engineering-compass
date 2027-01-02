import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-request-pipeline",
  moduleId: "node-nestjs",
  title: "Middleware, guards, interceptors, pipes and filters",
  summary: "Put each cross-cutting concern in the right Nest layer of the request pipeline.",
  status: "researched",
  reading: `## 1. Why Nest splits cross-cutting work into five layers

Every HTTP framework has a place for code that is not the business logic itself: logging, authentication, authorization, input validation, response shaping, error formatting. In plain Express, almost all of that is **middleware**, functions chained with \`next()\`. That works, but every concern ends up with the same tools: the raw \`req\`, \`res\` and \`next\`. Middleware does not know which route handler will run, cannot easily read metadata attached to that handler, and cannot see the value the handler returns unless it wraps \`res.send\`.

Nest keeps middleware, and adds four more kinds of component, each placed at a different point of the request and each given the information that point has:

| Component | Runs | Sees | Typical job |
|---|---|---|---|
| **Middleware** | First, before the route is handled | \`req\`, \`res\`, \`next\` | Request IDs, request context, logging of raw requests, wrapping third-party Express middleware, body parsing |
| **Guard** | After middleware, before interceptors and pipes | \`ExecutionContext\` (handler, controller class, arguments) | Authentication and authorization decisions |
| **Interceptor** | Around everything after the guards: pipes, handler and response | \`ExecutionContext\` and a \`CallHandler\` that returns an RxJS \`Observable\` | Timing and logging, mapping or wrapping responses, caching, timeouts, mapping errors |
| **Pipe** | Just before the handler, once per handler argument | The argument value and its \`ArgumentMetadata\` | Transforming and validating \`@Body()\`, \`@Param()\`, \`@Query()\` |
| **Exception filter** | Only when something throws and nothing caught it | The exception and an \`ArgumentsHost\` | Turning exceptions into consistent, safe HTTP responses |

The interview question asks for the role of each one and when to use each. The strongest answers add two things: the **order** in which they run, including the order between global, controller and route bindings, and **why** a concern belongs in one layer and not another. For example, authorization can technically be done in middleware or in an interceptor, but guards are designed for it because they know which handler is about to run.

A note on versions used in this course: the current major version is **NestJS 12**, and the latest release is **12.8.0** (29 December 2026). NestJS 12 was released on 27 August 2026 and requires Node.js 20.19+ or 22.12+. The lab apps in this course run on 12.8.0. NestJS 11 is still maintained (11.2.16 was released on the same day as 12.8.0). The pipeline order and the roles of the five components are the same in 10, 11 and 12; the version notes below point out the few details that changed.

---

## 2. The request lifecycle, step by step

The official request lifecycle page summarizes the flow like this: "a request flows through middleware, then guards, then interceptors, then pipes, and finally back through interceptors on the return path". Its full list is:

1. Incoming request
2. Middleware: globally bound middleware, then module-bound middleware
3. Guards: global, then controller, then route
4. Interceptors, pre-controller: global, then controller, then route
5. Pipes: global, controller, route, then route parameter pipes
6. Controller method handler
7. Service (if the handler calls one)
8. Interceptors, post-request: route, then controller, then global
9. Exception filters, only if an exception is still unhandled: route, then controller, then global
10. Server response

Two details in that list are easy to miss:

- **Interceptors run twice in spirit**: their "before" code runs on the way in, and their "after" code runs on the way out, in reverse order, like nested function calls.
- **Pipes run after the interceptors' "before" code**, not before. Pipes are part of what the interceptors wrap.

### Why pipes run inside interceptors: the source

The order is visible in \`packages/core/router/router-execution-context.ts\`. For each route, Nest builds a function that roughly does this:

\`\`\`ts
// simplified from RouterExecutionContext.create()
fnCanActivate && (await fnCanActivate([req, res, next]));   // 1. guards first

const resultOrDeferred = this.interceptorsConsumer.intercept(
  interceptors,
  [req, res, next],
  instance,
  callback,
  handler(args, req, res, next, ...),   // 2. the "next" the interceptors wrap
  contextType,
);
\`\`\`

The wrapped \`handler\` is the function that applies pipes and then calls the controller method:

\`\`\`ts
// simplified from the inner handler
const pendingPipes = fnApplyPipes && fnApplyPipes(args, req, res, next);
pendingPipes && (await pendingPipes);          // 3. pipes
const result = callback.apply(instance, args); // 4. controller method
\`\`\`

And the whole route callback is wrapped by \`RouterProxy.createProxy\`, which catches anything thrown and passes it to the route's \`ExceptionsHandler\`:

\`\`\`ts
try {
  await targetCallback(req, res, next);
} catch (e) {
  const host = new ExecutionContextHost([req, res, next]);
  exceptionsHandler.next(e, host);
  return res;
}
\`\`\`

So the structure is: guards, then interceptors wrapping (pipes, then handler), and a try/catch around all of it that leads to the filters. This structure explains several behaviors that otherwise look surprising:

- If a **guard** rejects the request, the interceptors never start, so an interceptor cannot log or transform a guard's error (chapter 7).
- If a **pipe** throws, the handler is not called, and the error travels back out through the interceptors, which can see it, and then to the filters.
- Errors thrown in **middleware** happen before the route callback. They are handled by the exceptions layer too, but only by **global** filters, because no route has been selected yet (chapter 4).

### Proof: logging the real order

The lab app binds two components of each kind at each level: global (\`APP_GUARD\`, \`APP_INTERCEPTOR\`, \`APP_PIPE\`, \`APP_FILTER\`, plus \`app.use()\` middleware), controller and route. Each component logs when it runs. For a successful \`GET /order\`:

\`\`\`text
GET /order -> 200 {"ok":true}
  middleware app.use
  middleware module
  guard global-1
  guard global-2
  guard controller-1
  guard controller-2
  guard route-1
  guard route-2
  interceptor global-1 before
  interceptor global-2 before
  interceptor controller-1 before
  interceptor controller-2 before
  interceptor route-1 before
  interceptor route-2 before
  pipe global
  pipe controller
  pipe route
  pipe param-id-second
  handler
  interceptor route-2 after
  interceptor route-1 after
  interceptor controller-2 after
  interceptor controller-1 after
  interceptor global-2 after
  interceptor global-1 after
\`\`\`

The output matches the documented list exactly: middleware, guards, interceptors going in (global to route), pipes, handler, interceptors coming out (route to global).

---

## 3. Order within each kind: global, controller, route

"Global", "controller" and "route" describe **where a component is bound**, not where its class is defined:

- **Global**: registered with \`app.useGlobalGuards()\`, \`app.useGlobalInterceptors()\`, \`app.useGlobalPipes()\` or \`app.useGlobalFilters()\`, or provided in a module with the \`APP_GUARD\`, \`APP_INTERCEPTOR\`, \`APP_PIPE\` or \`APP_FILTER\` token. For middleware, global means \`app.use()\` or a module middleware applied to all routes.
- **Controller**: the decorator (\`@UseGuards()\`, \`@UseInterceptors()\`, \`@UsePipes()\`, \`@UseFilters()\`) is placed on the controller class.
- **Route**: the decorator is placed on a handler method. Pipes can also be bound to a single parameter, for example \`@Param('id', ParseIntPipe)\`.

### The rule

For middleware, guards, interceptors (on the way in) and pipes, the order is **global, then controller, then route**, and within one level the order in which they were listed. The source builds the list the same way for guards, interceptors and pipes, in \`ContextCreator.createContext\`:

\`\`\`ts
return [
  ...this.createConcreteContext(globalMetadata || [], ...),
  ...this.createConcreteContext(classMetadata, ...),
  ...this.createConcreteContext(methodMetadata, ...),
];
\`\`\`

The lab output in chapter 2 shows it: \`guard global-1\`, \`guard global-2\`, \`guard controller-1\`, \`guard controller-2\`, \`guard route-1\`, \`guard route-2\`.

### Interceptors: first in, last out

Interceptors are nested. The global interceptor calls the controller interceptor, which calls the route interceptor, which calls the pipes and the handler. On the way back, the result passes through them in reverse: route, controller, global. The lab shows \`interceptor route-2 after\` first and \`interceptor global-1 after\` last.

This matters when interceptors transform the response. If a route interceptor wraps the result as \`{ data }\` and a global interceptor adds a field, the global one sees the already wrapped value. The same nesting applies to errors: an error from the handler passes through the route interceptor's operators first.

### Pipes: once per argument, and parameter pipes last

Global, controller and route pipes run for **every** argument of the handler, and parameter-level pipes run after them. The lifecycle page adds a less known detail: "at the route parameter level, when several parameters have pipes, the pipes process the last parameter first and the first parameter last".

The lab binds a global, a controller and a route pipe, plus one pipe on each of three parameters declared as \`@Body()\`, \`@Query()\`, \`@Param('id')\`:

\`\`\`text
pipe order: ["global","global","global","controller","controller","controller",
             "route","route","route","param-on-id","param-on-query","param-on-body"]
\`\`\`

Each level ran three times, once per argument, and the parameter pipes ran from the last parameter (\`id\`) to the first (\`body\`). One caveat about the NestJS 12.8.0 source: the pipes of different arguments are started in a loop and awaited together with \`Promise.all\`. For synchronous pipes the observed order is the documented one, but an asynchronous pipe on one argument can overlap with pipes on another argument, so in NestJS 12.8.0 do not rely on parameter pipes running strictly one after another when they are async. Earlier versions may behave differently.

### Filters: the lowest level first

Filters are the exception to "global first". The lifecycle page says: "Nest checks route-bound filters first, then controller-level filters, and finally global filters." The source does this by building the same global, controller, route list and then calling \`filters.reverse()\`.

Filters are also selected by **exception type**. The exceptions handler walks the reversed list and picks the first filter whose \`@Catch()\` list is empty (catch everything) or contains a type that the exception is an \`instanceof\`:

\`\`\`ts
filters.find(
  ({ exceptionMetatypes }) =>
    !exceptionMetatypes.length ||
    exceptionMetatypes.some(ExceptionMetaType => exception instanceof ExceptionMetaType),
);
\`\`\`

Only **one** filter handles an exception. "Exceptions can't be passed from filter to filter; if a route-level filter catches the exception, a controller-level or global filter can't catch the same exception."

Because the list is reversed, when several filters are bound at the **same** level, the one declared **last** is checked first. The docs warn: "When combining a catch-everything filter with one bound to a specific exception type, declare the catch-everything filter **first**, so the more specific filter can still handle the type it is bound to." The lab checks this with \`@UseFilters(AllF, HttpF)\` and the reverse:

\`\`\`text
all-first          -> 400 {"handledBy":"http-only"}
http-first         -> 400 {"handledBy":"catch-all"}
all-first-unknown  -> 500 {"handledBy":"catch-all"}
\`\`\`

With the catch-all filter declared first, the \`HttpException\` went to the \`@Catch(HttpException)\` filter, and an unknown error fell through to the catch-all. With the catch-all declared last, it caught the \`HttpException\` too, and the specific filter never ran.

### Proof of filter order across levels

In the order lab, \`GET /order/boom\` throws a \`BadRequestException\` in the handler, and route, controller and global catch-all filters are bound:

\`\`\`text
GET /order/boom -> 400 {"handledBy":"route"}
  ...
  handler
  interceptor route-2 saw error
  interceptor route-1 saw error
  interceptor controller-2 saw error
  interceptor controller-1 saw error
  interceptor global-2 saw error
  interceptor global-1 saw error
  filter route
\`\`\`

The route filter handled it, and the controller and global filters did not run. The error also passed through every interceptor on the way out, from route to global, before reaching the filter.

---
## 4. Middleware: the earliest point, with \`req\`, \`res\` and \`next\`

Middleware is "a function that is called **before** the route handler". It has access to the request and response objects and to \`next()\`. Nest middleware is, by default, Express-style middleware, and it can do what Express middleware can: run code, change \`req\` and \`res\`, end the response, or call \`next()\`.

### Class middleware and functional middleware

A class middleware is \`@Injectable()\` and implements \`NestMiddleware\` with a \`use(req, res, next)\` method. Because it is a provider, it can inject dependencies:

\`\`\`ts
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const raw = req.headers['x-request-id'];
    const incoming = Array.isArray(raw) ? raw[0] : raw;
    const requestId = incoming && incoming.length <= 128 ? incoming : randomUUID();
    (req as Request & { requestId: string }).requestId = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  }
}
\`\`\`

If the middleware needs no dependencies, it can be a plain function. The docs suggest functional middleware "whenever your middleware doesn't need any dependencies".

### Binding middleware

Middleware is not listed in \`@Module()\`. It is bound in the \`configure()\` method of a module that implements \`NestModule\`:

\`\`\`ts
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestIdMiddleware)
      .forRoutes('{*splat}');
  }
}
\`\`\`

Useful options of the consumer:

- \`apply(a, b, c)\` binds several middleware that run in that order.
- \`forRoutes()\` accepts paths, \`{ path, method }\` objects, or controller classes.
- \`exclude()\` removes routes, for example health checks.

There is also \`app.use(fn)\` in \`main.ts\`, which registers middleware on the underlying HTTP platform. The docs note that middleware registered this way "cannot access the DI container", so it must be functional. To use a class middleware for all routes, bind it with \`.forRoutes()\` in a module.

### Order of middleware

Globally bound middleware runs first, then module-bound middleware, in binding order. For middleware bound in different modules, the lifecycle page gives this order: middleware from global modules (\`@Global()\`) first, then middleware bound in the root module, then middleware from other modules "ordered by their distance from the root module in the import graph". The lab shows \`app.use\` middleware before the module middleware.

### Path matching differs between adapters

A plain string path in \`forRoutes()\` matches subpaths on Express and on the Node adapter (recommended since NestJS 12.3 and planned as the default in NestJS 13), but on Fastify it matches only that exact path. The docs recommend putting the slash inside an optional wildcard, \`forRoutes('cats/{*splat}')\`, to match \`/cats\` and its subpaths on every adapter. The wildcard syntax with a name, such as \`*splat\`, is the current style; older codebases often use \`*\` or \`(.*)\`.

### Errors in middleware

Throwing an \`HttpException\` from middleware, or calling \`next(err)\`, sends the error to the exceptions layer. Async middleware must be declared \`async\` (or return a promise) so that a rejection is forwarded.

The important limitation: "Because middleware runs before a route handler is selected, only **global** exception filters catch exceptions thrown from middleware." The lab binds a route filter on the \`mwerr\` controller and throws \`NotFoundException\` from a middleware:

\`\`\`text
GET /mwerr -> 404 {"handledBy":"global"}
  middleware app.use
  middleware module
  filter global
\`\`\`

The route filter was skipped and the global filter answered. If the application has no global filter, the built-in one answers.

### What middleware is good for

- **Correlation and request IDs**, because it is the first code that sees the request.
- **Request context** with \`AsyncLocalStorage\`, because wrapping \`next()\` in \`als.run()\` makes the store visible to everything that follows (chapter 11).
- **Logging raw requests**, including requests that match no route.
- **Third-party Express middleware** such as \`helmet\`, \`compression\` or \`cookie-parser\`, which are written as middleware.
- **Body parsing** configuration. With Express and the Node adapter, Nest registers the JSON and urlencoded parsers by default.

Middleware is a weaker fit for authorization, because it does not know which handler will run (chapter 6).

---

## 5. Guards: deciding whether the handler may run

A guard is an \`@Injectable()\` class that implements \`CanActivate\`. The docs give it "a **single responsibility**": to determine "whether a given request will be handled by the route handler", based on runtime conditions such as permissions, roles or ACLs.

\`\`\`ts
export interface CanActivate {
  canActivate(context: ExecutionContext): boolean | Promise<boolean> | Observable<boolean>;
}
\`\`\`

- Returning \`true\` lets the request continue.
- Returning \`false\` makes Nest throw a \`ForbiddenException\`, which produces \`403\` with \`"Forbidden resource"\`.
- Throwing your own exception gives a different response, for example \`throw new UnauthorizedException()\` for \`401\`.

Guards run **after all middleware** and **before any interceptor or pipe**. That position is useful: a rejected request never pays for validation or for the handler.

\`GuardsConsumer.tryActivate\` in the source loops over the guards in order and stops at the first one that returns \`false\`. It accepts a boolean, a promise, or an observable; an observable that completes without emitting counts as a denial.

### \`ExecutionContext\`: what guards and interceptors know

\`ExecutionContext\` extends \`ArgumentsHost\`. \`ArgumentsHost\` gives access to the handler's arguments in any transport:

- \`getType()\` returns \`'http'\`, \`'rpc'\` or \`'ws'\` (GraphQL adds \`'graphql'\`).
- \`switchToHttp().getRequest()\` and \`.getResponse()\` return the platform request and response.
- \`switchToRpc()\` and \`switchToWs()\` do the same for microservices and WebSockets.

\`ExecutionContext\` adds:

- \`getHandler()\`: a reference to the handler method that will run.
- \`getClass()\`: the controller **class**, not an instance.

This is the key difference from middleware: a guard knows which handler is about to run, so it can read metadata attached to that handler or controller.

### Roles with metadata and \`Reflector\`

Nest lets you attach custom metadata to handlers and controllers. The modern way is \`Reflector.createDecorator\`, which creates a typed decorator:

\`\`\`ts
import { Reflector } from '@nestjs/core';

export const Roles = Reflector.createDecorator<string[]>();
export const Public = Reflector.createDecorator<boolean>();
\`\`\`

The older way is \`SetMetadata\`:

\`\`\`ts
export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
\`\`\`

Both work. \`createDecorator\` gives type checking and lets you pass the decorator itself to the \`Reflector\`; \`SetMetadata\` gives control over the key and supports decorators with several arguments.

A global authentication guard and a roles guard:

\`\`\`ts
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride(Public, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw new UnauthorizedException('Missing token');
    req.user = await this.tokens.verify(token); // throws 401 if invalid
    return true;
  }
}
\`\`\`

\`\`\`ts
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride(Roles, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { user } = context.switchToHttp().getRequest();
    if (!user || !required.some((role) => user.roles.includes(role))) {
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
\`\`\`

\`\`\`ts
@Controller('reports')
@Roles(['user', 'admin'])
export class ReportsController {
  @Get() list() { /* ... */ }

  @Get('admin')
  @Roles(['admin'])
  admin() { /* ... */ }

  @Get('health')
  @Public()
  health() { /* ... */ }
}
\`\`\`

\`Reflector\` methods:

- \`get(decorator, target)\` reads metadata on one target.
- \`getAllAndOverride(decorator, [handler, class])\` returns the first defined value, so method metadata overrides controller metadata.
- \`getAllAndMerge(decorator, [handler, class])\` merges arrays or objects from all targets.

### Global guards: authenticate by default

Registering the authentication guard globally makes every route protected unless it is marked \`@Public()\`. That is safer than remembering to add \`@UseGuards()\` to every controller, because a forgotten decorator leaves a route open. The order of global guards matters: the authentication guard must run before the roles guard, because the roles guard reads \`req.user\`.

\`\`\`ts
@Module({
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
\`\`\`

### Proof: global auth, roles and public routes

The lab registers \`AuthGuard\` and then \`RolesGuard\` as \`APP_GUARD\`, with fake tokens \`Bearer user\` and \`Bearer admin\`:

\`\`\`text
/reports (no token) -> 401 {"message":"Missing token","error":"Unauthorized","statusCode":401}
/reports Bearer user -> 200 {"requestId":"rid-reports","user":{"id":1,"roles":["user"]}}
/reports/admin Bearer user -> 403 {"message":"Insufficient role","error":"Forbidden","statusCode":403}
/reports/admin Bearer admin -> 200 {"requestId":"rid-reportsadmin","user":{"id":1,"roles":["admin"]}}
/reports/health (no token) -> 200 {"requestId":"rid-reportshealth","user":null}
\`\`\`

The \`@Roles(['admin'])\` on the method overrode the controller's \`@Roles(['user', 'admin'])\` through \`getAllAndOverride\`, and \`@Public()\` let the health route through without a token.

A trap worth knowing: \`@Public()\` is only a piece of metadata. Each guard that should respect it must read it. If \`RolesGuard\` does not check \`Public\`, a public route inside a controller with \`@Roles()\` is still rejected by the roles check. The same lab, with the \`Public\` check removed from \`RolesGuard\`, returned:

\`\`\`text
/reports/health (no token) -> 403 {"message":"Insufficient role","error":"Forbidden","statusCode":403}
\`\`\`

### 401 versus 403

Use \`401 Unauthorized\` when the caller is not authenticated (no token, invalid token), and \`403 Forbidden\` when the caller is authenticated but not allowed. A guard returning \`false\` always produces 403, so throw \`UnauthorizedException\` yourself when authentication fails.

### Guards and Passport

Many Nest projects use \`@nestjs/passport\`, where \`AuthGuard('jwt')\` is itself a guard. You can extend it to customize behavior, for example to override \`handleRequest\` and throw your own \`UnauthorizedException\`. The strategies and JWT details belong to authentication; for this question, the point is that Passport plugs into the guard layer.

---

## 6. Middleware or guard for authentication?

The guards page explains the usual split: "Middleware is a good fit for authentication, because tasks such as validating a token and attaching properties to the \`request\` object are not tied to a particular route context (and its metadata)." But "Middleware, however, is context-blind by nature: it doesn't know which handler will be executed after it calls \`next()\`."

A practical rule:

- **Authentication** (who is calling?) can live in middleware or in a guard. Middleware can verify a token and attach \`req.user\`.
- **Authorization** (may this caller run this handler?) belongs in a guard, because it depends on the handler and its metadata, such as \`@Roles()\`.

Even for authentication, a global guard is often the better default, for three reasons:

1. **Public routes.** With middleware, making a route public means listing it in \`exclude()\`, by path. Paths can drift when routes change, and exclusions interact with the global prefix and versioning. With a guard, \`@Public()\` sits on the handler itself.
2. **Non-HTTP contexts.** Guards also run for microservice message handlers and WebSocket gateways, and they can check \`context.getType()\`. Middleware is an HTTP concept.
3. **Errors.** A guard throws exceptions that route and controller filters can handle. Errors from middleware reach only global filters.

Middleware still makes sense when authentication must happen before something that runs before guards, or when you reuse existing Express authentication middleware. A common design is middleware for request IDs and context, and guards for authentication and authorization.

---
## 7. Interceptors: wrapping the handler with RxJS

An interceptor is an \`@Injectable()\` class that implements \`NestInterceptor\`:

\`\`\`ts
export interface NestInterceptor<T = any, R = any> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<R> | Promise<Observable<R>>;
}

export interface CallHandler<T = any> {
  handle(): Observable<T>;
}
\`\`\`

The docs describe interceptors with ideas from aspect-oriented programming. They can:

- bind extra logic before or after the handler
- transform the result returned by the handler
- transform the exception thrown by the handler
- extend the basic behavior
- completely override the handler, for example to return a cached response

### How the wrapping works

Code placed **before** \`next.handle()\` runs before pipes and the handler. \`next.handle()\` returns an \`Observable\` of the handler's result, and RxJS operators on that stream act on the result **after** the handler. If an interceptor does not call \`next.handle()\`, the handler never runs.

The handler is called only when the observable is subscribed to, and Nest subscribes to the stream that \`intercept()\` returns. This is why returning \`of(cachedValue)\` without calling \`handle()\` skips the handler.

### Logging and timing with \`tap\`

\`\`\`ts
@Injectable()
export class TimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TimingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const started = Date.now();
    const req = context.switchToHttp().getRequest();
    return next.handle().pipe(
      tap({
        next: () => this.logger.log(\`\${req.method} \${req.url} ok \${Date.now() - started}ms\`),
        error: (err) => this.logger.warn(\`\${req.method} \${req.url} failed \${Date.now() - started}ms\`),
      }),
    );
  }
}
\`\`\`

\`tap(() => ...)\` with a single function runs only when the stream emits a value, **not** when the handler throws. The docs point this out and suggest an observer object with an \`error\` callback, as above, or \`finalize()\`, which runs on both success and error.

### Mapping responses with \`map\`

\`\`\`ts
@Injectable()
export class WrapDataInterceptor<T> implements NestInterceptor<T, { data: T }> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<{ data: T }> {
    return next.handle().pipe(map((data) => ({ data })));
  }
}
\`\`\`

Response mapping does not work when the handler takes over the response with \`@Res()\` and sends it itself, unless \`passthrough\` is enabled.

Nest also ships \`ClassSerializerInterceptor\`, which applies \`class-transformer\` rules such as \`@Exclude()\` to the response, and since NestJS 12, \`StandardSchemaSerializerInterceptor\`, which validates and transforms outgoing responses with a Standard Schema.

### Caching by overriding the stream

\`\`\`ts
intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
  const req = context.switchToHttp().getRequest();
  const key = \`cache:\${req.originalUrl}\`;
  return from(this.cache.get(key)).pipe(
    mergeMap((cached) => (cached !== null ? of(cached) : next.handle().pipe(
      tap((value) => void this.cache.set(key, value, 60)),
    ))),
  );
}
\`\`\`

When the cached value is returned, \`next.handle()\` is never called, so pipes and the handler are skipped. Guards, however, have already run, which is good: a cached response is still protected by authorization. Cache keys, TTLs and invalidation are a separate topic; the point here is that interceptors can skip the handler.

### Timeouts with \`timeout\` and \`catchError\`

\`\`\`ts
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      timeout(5_000),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          return throwError(() => new RequestTimeoutException());
        }
        return throwError(() => err);
      }),
    );
  }
}
\`\`\`

\`timeout(5000)\` makes the stream fail with a \`TimeoutError\` if no value arrives within 5 seconds. \`catchError\` turns that into a \`RequestTimeoutException\` (408) and rethrows any other error unchanged. Forgetting the \`if\` and mapping every error to a timeout is a common bug: every failure would then look like a timeout.

The lab uses a 200 ms limit and maps the timeout to 504 instead, to show that the status is your choice:

\`\`\`text
slow -> 504 {"statusCode":504,"error":"GATEWAY_TIMEOUT","message":"Request timed out","requestId":"generated-1","path":"/slow"} after 208 ms; handler finished yet? false
handler finished later? true
fast -> 200 {"done":true}
\`\`\`

The client received the error after about 208 ms, but the handler, which waited 600 ms, **still finished later**. The docs say the same: "Unsubscribing from the handler's stream doesn't abort work the handler has already started (such as a pending database query)". A timeout interceptor protects the client from waiting, but it does not cancel the work. Real cancellation needs cooperation from the code that does the work, for example an \`AbortSignal\` passed down to it (see the Memora example in chapter 15, and cancellation in Q17, chapter 4).

### The trap: interceptors do not see errors from guards

The lifecycle page says "any errors thrown by pipes, controllers, or services can be read in an interceptor's \`catchError\` operator". Guards are not in that list, because guards run before interceptors. The lab binds a controller interceptor on a route whose controller guard throws \`ForbiddenException\`:

\`\`\`text
GET /deny -> 403 {"handledBy":"global"}
  middleware app.use
  middleware module
  guard global-1
  guard global-2
  guard deny
  filter global
\`\`\`

The interceptor never logged "before" and never saw the error. The error went straight to the filters. So logging that must include rejected requests, such as access logs with 401 and 403 responses, belongs in middleware, or in a response \`finish\` listener registered by middleware, not only in an interceptor.

### Why not authorization in an interceptor?

An interceptor can read the request and the handler metadata, so it could technically reject a request. But it is the wrong layer:

- Guards exist for that decision and run earlier, before pipes spend time validating input for a request that will be rejected.
- An interceptor that forgets to call \`next.handle()\` or mishandles its stream can change behavior in ways that are harder to see.
- Tools, documentation and other developers expect authorization in guards.

The interview tips make the same point: do not put authorization in an interceptor only because it can access the request.

### RxJS in one paragraph

An \`Observable\` is a lazy stream of values over time. Nest uses it because a handler may return a promise, a value, or an observable (for example server-sent events), and operators give a uniform way to transform, time or replace the result. The operators you need for interceptors are few: \`tap\` (side effects), \`map\` (transform values), \`catchError\` (handle or replace errors), \`timeout\`, \`finalize\` (cleanup on complete, error or unsubscribe), and \`of\` (a stream with one value).

---

## 8. Pipes: transforming and validating handler arguments

A pipe is an \`@Injectable()\` class that implements \`PipeTransform\`:

\`\`\`ts
transform(value: any, metadata: ArgumentMetadata): any;

interface ArgumentMetadata {
  type: 'body' | 'query' | 'param' | 'custom';
  metatype?: Type<unknown>;
  data?: string;
  schema?: StandardSchemaV1;
}
\`\`\`

Pipes have two typical uses:

- **Transformation**: convert input to the form the handler expects, for example a string id to a number.
- **Validation**: check input and either pass it through or throw.

Pipes run "immediately before a method is invoked", receive the arguments destined for the method, and the value they return **replaces** the argument. If a pipe throws, the handler is not called, and the exception goes to the exceptions layer.

### Binding pipes

- **Parameter**: \`@Param('id', ParseIntPipe) id: number\`. Only this argument goes through the pipe.
- **Route**: \`@UsePipes(new ValidationPipe())\` on a method.
- **Controller**: \`@UsePipes()\` on the class.
- **Global**: \`app.useGlobalPipes()\` or \`APP_PIPE\`.

Built-in pipes include \`ValidationPipe\`, \`StandardSchemaValidationPipe\` (NestJS 12), \`ParseIntPipe\`, \`ParseFloatPipe\`, \`ParseBoolPipe\`, \`ParseArrayPipe\`, \`ParseUUIDPipe\`, \`ParseEnumPipe\`, \`ParseDatePipe\`, \`DefaultValuePipe\` and \`ParseFilePipe\`.

\`\`\`ts
@Get()
findAll(
  @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  @Query('active', new DefaultValuePipe(false), ParseBoolPipe) active: boolean,
) { /* ... */ }
\`\`\`

Pipes on the same parameter run in the order they are listed, so \`DefaultValuePipe\` comes before \`ParseIntPipe\`.

### \`metatype\` and why DTOs are classes

\`metadata.metatype\` is the TypeScript type of the parameter, taken from the emitted decorator metadata. If the parameter is typed with an **interface**, the type disappears at compile time and \`metatype\` is \`Object\`, so \`ValidationPipe\` has nothing to validate against. That is why DTO validation uses classes. The details of \`ValidationPipe\`, \`whitelist\`, \`forbidNonWhitelisted\` and transformation options are covered in Q20.

### Custom pipes

\`\`\`ts
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    if (!/^[a-f0-9]{24}$/.test(value)) {
      throw new BadRequestException(\`\${metadata.data ?? 'id'} must be a valid id\`);
    }
    return value;
  }
}
\`\`\`

Pipes can also be async and inject services, for example a pipe that loads an entity by id. Be careful with that pattern: it mixes input handling with data access and authorization, and a missing entity may need a 404 while a forbidden one needs a 403. Many teams keep pipes limited to syntactic checks and do lookups in services.

---
## 9. Exception filters: turning exceptions into safe responses

Nest has a built-in **exceptions layer** that handles any exception that is not caught by application code while a request is processed. The built-in global filter:

- handles \`HttpException\` and its subclasses by sending the status from \`getStatus()\` and the body from \`getResponse()\`;
- for unrecognized exceptions, responds with \`500\` and \`{ "statusCode": 500, "message": "Internal server error" }\`, and logs the error;
- recognizes some HTTP-error-shaped errors, such as errors from the \`http-errors\` library and Fastify errors, and uses their \`statusCode\` and \`message\`. Since NestJS 12.2, if such an error has \`expose: false\`, the response uses the standard reason phrase instead of the error's message.

### \`HttpException\`

\`\`\`ts
throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
throw new NotFoundException('Lesson plan not found');
throw new BadRequestException({ message: ['name must be a string'], error: 'Bad Request' });
\`\`\`

The first argument can be a string or an object. An object replaces the whole response body. The optional third argument, \`options\`, accepts a \`cause\`, which is kept for logging and never serialized, and since NestJS 12.0 an \`errorCode\`, a stable machine-readable identifier that **is** serialized into the response:

\`\`\`ts
throw new BadRequestException('Password is too weak', { errorCode: 'WEAK_PASSWORD' });
// { "message": "Password is too weak", "error": "Bad Request", "statusCode": 400, "errorCode": "WEAK_PASSWORD" }
\`\`\`

Nest also warns that an \`Error\` nested inside a response object is serialized like any other value, and some errors, such as an \`AxiosError\`, include request headers and the stack trace. Pass the original error as \`cause\` instead.

Built-in exceptions are not logged by default, because they extend \`IntrinsicException\` and are treated as part of normal flow. Unexpected errors are logged by the built-in filter.

### Custom filters

\`\`\`ts
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    response.status(exception.getStatus()).json({
      statusCode: exception.getStatus(),
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
\`\`\`

- \`@Catch()\` with no arguments catches everything. \`@Catch(A, B)\` catches those types and their subclasses.
- \`catch()\` receives the exception and an \`ArgumentsHost\`, not an \`ExecutionContext\`. Filters do not get \`getHandler()\` or \`getClass()\`.
- With Fastify, use \`reply.send()\` instead of \`response.json()\`. To stay independent of the adapter, use \`HttpAdapterHost\` and \`httpAdapter.reply()\`.

Filters can be bound with \`@UseFilters()\` on a method or controller, globally with \`app.useGlobalFilters()\`, or with \`APP_FILTER\`. The docs prefer passing filter classes rather than instances to \`@UseFilters()\`, so Nest can reuse instances.

### Extending the built-in filter

To change only part of the behavior, extend \`BaseExceptionFilter\` and call \`super.catch()\`. A global filter can extend it when registered with \`APP_FILTER\`, or when created with the \`HttpAdapter\` passed to its constructor. Controller and route filters that extend it should not be created with \`new\`; let Nest instantiate them.

### A safe, consistent error body

A production filter has the same two jobs as the HTTP edge in Go (see Q16): tell the client enough to act, and reveal nothing about internals. A good body has:

- the HTTP status;
- a stable machine-readable code, such as \`LESSON_PLAN_NOT_FOUND\`;
- a safe message;
- a request ID, so support can find the log entry;
- optionally the path and a timestamp.

For unexpected errors, the message is generic, and the real error with its stack is logged once, with the request ID.

\`\`\`ts
@Catch()
export class SafeExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SafeExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception; // see chapter 12
    const { httpAdapter } = this.adapterHost;
    const req = host.switchToHttp().getRequest();
    const res = host.switchToHttp().getResponse();
    const requestId: string = req.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'INTERNAL_ERROR';
    let message: unknown = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message = typeof body === 'string' ? body : (body as any).message ?? message;
      error = exception.errorCode ?? HttpStatus[status];
    } else {
      this.logger.error({ requestId, err: exception });
    }

    httpAdapter.reply(
      res,
      { statusCode: status, error, message, requestId, path: httpAdapter.getRequestUrl(req) },
      status,
    );
  }
}
\`\`\`

Lab output, with the request ID set by middleware from \`x-request-id\`:

\`\`\`text
notfound -> 404 {"statusCode":404,"error":"LESSON_PLAN_NOT_FOUND","message":"Lesson plan not found","requestId":"req-42","path":"/safe/notfound"}
crash -> 500 {"statusCode":500,"error":"INTERNAL_ERROR","message":"Internal server error","requestId":"req-42","path":"/safe/crash"}
bad -> 400 {"statusCode":400,"error":"BAD_REQUEST","message":["name must be a string"],"requestId":"req-42","path":"/safe/bad"}
missing-route -> 404 {"statusCode":404,"error":"NOT_FOUND","message":"Cannot GET /safe/missing-route","requestId":"req-42","path":"/safe/missing-route"}
{"level":"error","requestId":"req-42","err":"Error: connect ECONNREFUSED 10.0.0.5:5432 password=secret ..."}
\`\`\`

The crash threw an error containing a database address and a password. The client received only "Internal server error" and the request ID, while the log kept the full error with the same request ID. The unknown route also went through the global filter, which is why it has the same shape.

Some details to get right:

- **Headers already sent.** If the response has started, for example a stream that fails halfway, a filter cannot change the status. The built-in filter ends or destroys such a response instead of writing a second body.
- **Errors outside the request.** A catch-all filter only sees exceptions that propagate out of the request handling chain. An error thrown in a \`setTimeout\` callback or in an unawaited promise is not caught by any filter and must be handled at the process level.
- **Problem Details.** RFC 9457 defines a standard error format (\`application/problem+json\`) with \`type\`, \`title\`, \`status\`, \`detail\` and \`instance\`. You can produce it from a filter if your API follows that standard.

### Filters or interceptors for errors?

Both can transform errors, but they have different scopes. An interceptor's \`catchError\` sees errors from pipes, the handler and services, but not from guards or middleware, and it only applies where the interceptor is bound. A global filter sees errors from middleware, guards, interceptors, pipes and handlers, and is the single place that decides the final body. A common design maps specific errors in interceptors only when needed, and uses one global catch-all filter for the response shape and logging.

---

## 10. Global registration: \`useGlobal*\` versus \`APP_*\`

There are two ways to register a global guard, interceptor, pipe or filter.

**On the application instance**, in \`main.ts\`:

\`\`\`ts
app.useGlobalGuards(new RolesGuard());
app.useGlobalInterceptors(new TimingInterceptor());
app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
app.useGlobalFilters(new SafeExceptionFilter(app.get(HttpAdapterHost)));
\`\`\`

The docs warn that a component registered this way "cannot inject dependencies, because the registration happens outside the context of any module". You create the instance yourself, so you must pass its dependencies manually, as with \`HttpAdapterHost\` above.

**As a provider in a module**, with the \`APP_*\` tokens from \`@nestjs/core\`:

\`\`\`ts
@Module({
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: TimingInterceptor },
    { provide: APP_PIPE, useClass: ValidationPipe },
    { provide: APP_FILTER, useClass: SafeExceptionFilter },
  ],
})
export class AppModule {}
\`\`\`

Nest creates these instances through the DI container, so they can inject services, configuration and the \`Reflector\`. The component is global no matter which module registers it; the docs recommend the module where it is defined.

Details worth knowing:

- Each \`APP_*\` token can be registered several times, in the same or different modules, and all of them run, in registration order.
- The \`APP_*\` tokens are consumed by the framework during bootstrap. They cannot be retrieved later with \`app.get()\` or injected elsewhere.
- Since 12.8.0, calling \`useGlobalPipes()\`, \`useGlobalGuards()\`, \`useGlobalInterceptors()\` or \`useGlobalFilters()\` after \`app.init()\` logs a warning, because they may not apply to routes that are already registered.
- In a **hybrid application** (HTTP plus microservices), \`useGlobalGuards()\` and \`useGlobalPipes()\` do not apply to the connected microservices by default, and \`useGlobalFilters()\` does not set up filters for gateways or hybrid applications. Check the hybrid application page when you combine transports.
- Request-scoped or transient global filters registered with \`APP_FILTER\` are not applied to exceptions thrown outside controllers, such as in middleware, for unknown routes, or while parsing the body. Nest logs a warning about this. Use a default-scoped global filter for those cases.
- Request-scoped and transient enhancers registered with \`APP_*\` tokens apply to controllers, gateways and resolvers, but handlers that an integration finds on other providers, such as queue consumers, only get default-scoped ones.

For middleware, the equivalent choice is \`app.use()\` (no DI) versus module middleware with \`MiddlewareConsumer\` (DI available).

---
## 11. Request context with \`AsyncLocalStorage\`

Many layers need the same per-request data: a request ID for logs, the current user, a tenant ID. Passing it through every method works but clutters signatures. Request-scoped providers are another option, with a cost (see Q4). Node's \`AsyncLocalStorage\` keeps a store that follows the asynchronous call chain started inside \`als.run(store, callback)\`, similar to thread-local storage (see Q3 for how it works on one thread).

Middleware is the natural place to open the store, because it runs first and calls \`next()\` to continue the chain:

\`\`\`ts
export const als = new AsyncLocalStorage<{ requestId: string; userId?: string }>();

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const raw = req.headers['x-request-id'];
  const requestId = (Array.isArray(raw) ? raw[0] : raw) ?? randomUUID();
  res.setHeader('x-request-id', requestId);
  als.run({ requestId }, () => next());
}
\`\`\`

Any singleton service, guard, interceptor or filter that runs later in the same request can read it:

\`\`\`ts
const requestId = als.getStore()?.requestId;
\`\`\`

A guard can add the user to the store after authentication, as the lab does, so services can know who is calling without receiving \`req\`. In the lab output of chapter 5, the service returned the request ID set by the middleware and the user set by the guard.

Points to remember:

- Use \`run()\`, not \`enterWith()\`. The Node docs mark \`enterWith\` as experimental. NestJS 12.7.4 and 12.7.5 fixed cases where a store set with \`enterWith()\` in a guard was not visible later, and 12.8.0 fixed a similar WebSocket case, which shows how fragile \`enterWith()\` can be.
- The store is \`undefined\` outside a request unless you open one, for example at startup.
- Background jobs do not go through HTTP middleware. If a job needs context, open a store at the start of the job, for example with IDs carried in the job data.
- The community package **nestjs-cls** wraps \`AsyncLocalStorage\` and can mount the middleware automatically. NestJS 12's \`@nestjs/observe\` also keeps a store per request, job or message.

---

## 12. Non-HTTP contexts: microservices, WebSockets and BullMQ

Nest can run the same application logic over HTTP, microservices and WebSockets. Guards, interceptors, pipes and filters are designed to work across these contexts through \`ArgumentsHost\` and \`ExecutionContext\`.

### Microservices and WebSockets

Microservice message handlers go through the same kinds of components. In the Nest source, \`RpcContextCreator\` uses the same guards, interceptors and pipes context creators and consumers as HTTP routes. \`context.getType()\` returns \`'rpc'\` for microservices and \`'ws'\` for WebSockets, and \`switchToRpc()\` gives the message data and context instead of a request and response.

A guard that reads \`switchToHttp().getRequest()\` gets the wrong object in an RPC context. Write shared components like this:

\`\`\`ts
canActivate(context: ExecutionContext): boolean {
  if (context.getType() !== 'http') return true; // or handle rpc/ws explicitly
  const req = context.switchToHttp().getRequest();
  // ...
}
\`\`\`

Exception filters for microservices usually extend \`BaseRpcExceptionFilter\` and return an observable, and WebSocket filters send an error event to the client. A global HTTP filter that assumes \`switchToHttp()\` should check \`host.getType()\` before using HTTP methods, as the safe filter in chapter 9 does.

### BullMQ processors

BullMQ processors are different. Per the \`@nestjs/bullmq\` 12.1.0 source, the \`BullExplorer\` finds \`@Processor()\` providers and registers a worker whose processor function is the instance's \`process\` method, bound directly:

\`\`\`js
processor = instance[methodKey].bind(instance);
processor = this.processorDecoratorService.decorate(processor);
\`\`\`

Per that source, there is no guards, interceptors or pipes consumer in that path, and no HTTP exceptions handler. The reason is that guards, interceptors and pipes are **enhancers** that Nest wraps around controllers, WebSocket gateways and microservice handlers. A BullMQ processor is a plain provider, discovered by \`BullExplorer\` among the module providers, so Nest never wraps its \`process\` method in that pipeline. So:

- Guards, interceptors and pipes bound to controllers do **not** run for jobs. A global \`APP_GUARD\` does not protect a processor.
- An exception thrown by \`process()\` is not turned into an HTTP response. It fails the job, and BullMQ applies its retry and failure rules.
- There is no HTTP request, so there is no request ID unless the job data carries one. Open an \`AsyncLocalStorage\` store at the start of \`process()\` if you want correlation in logs.

The practical consequence: cross-cutting logic for jobs, such as logging, timing, validation of job data and error handling, goes inside the processor or in helpers it calls, or in BullMQ worker events such as \`failed\`. Authorization for jobs is a domain question: the job should carry enough information to check what it is allowed to do, and the worker must apply those checks itself.

---

## 13. Adapters: Express, Fastify and the Node adapter

Nest 12 runs on three HTTP adapters: Express (\`@nestjs/platform-express\`, the default in NestJS 12 when no adapter is passed), Fastify (\`@nestjs/platform-fastify\`), and the **Node adapter** (\`@nestjs/platform-node\`), which runs directly on \`node:http\`. Starting with NestJS 12.3, the docs recommend the Node adapter, and they say it will become the default in NestJS 13. Its request and response objects have Express-style helpers.

The pipeline order is the same on all adapters, but middleware differs:

- On **Fastify**, middleware receives the **raw** \`req\` and \`res\` (through \`@fastify/middie\`), not Fastify's wrappers. The raw \`res\` has no \`status()\` or \`json()\`, so calling them throws and the request fails with 500. The docs recommend throwing an exception from middleware instead.
- On Fastify, middleware runs before the body is parsed, and the raw request has no route parameters, so \`req.body\` and \`req.params\` are \`undefined\`. Checks that need them belong in a guard.
- Guards, interceptors and filters receive Fastify's \`FastifyRequest\` and \`FastifyReply\` from \`switchToHttp()\`.

The lab ran the same module middleware on Express and Fastify:

\`\`\`text
== express
  middleware sees: body = {"a":1}  params = {}  res.json is function  url = /
/items -> 201 {"ok":true}
  middleware sees: body = undefined  params = {}  res.json is function  url = /5
/items/5 -> 200 {"ok":true}
  middleware sees: body = undefined  params = {}  res.json is function  url = /5/sub
/items/5/sub -> 404 {"message":"Cannot GET /items/5/sub","error":"Not Found","statusCode":404}
/reject -> 401 {"message":"no"}
/throw -> 401 {"message":"thrown from middleware","error":"Unauthorized","statusCode":401}
== fastify
  middleware sees: body = undefined  params = undefined  res.json is undefined  url = /
/items -> 201 {"ok":true}
/items/5 -> 200 {"ok":true}
/items/5/sub -> 404 {"message":"Cannot GET /items/5/sub","error":"Not Found","statusCode":404}
/reject -> 500 {"statusCode":500,"message":"Internal server error"}
/throw -> 401 {"message":"thrown from middleware","error":"Unauthorized","statusCode":401}
\`\`\`

\`RejectMw\` answered with \`res.status(401).json(...)\`. On Express it returned 401; on Fastify it failed with 500. \`ThrowMw\`, which throws \`UnauthorizedException\`, returned 401 on both. Also note that on Express, \`forRoutes('items')\` ran the middleware for \`/items/5/sub\`, while on Fastify it did not. And even on Express, \`req.params\` was empty in this module middleware, because the route parameters are filled in by the route that matches later. Do not read route parameters in middleware; use a guard or the handler.

---

## 14. Testing guards, interceptors and filters

### Unit tests

Guards and interceptors receive an \`ExecutionContext\`, so a unit test can pass a small fake:

\`\`\`ts
function fakeContext(headers: Record<string, string>, handler = () => {}, cls = class {}): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
    getHandler: () => handler,
    getClass: () => cls,
  } as unknown as ExecutionContext;
}

it('allows admins', () => {
  expect(new AdminGuard().canActivate(fakeContext({ 'x-role': 'admin' }))).toBe(true);
});
\`\`\`

For a roles guard that uses \`Reflector\`, pass a real \`Reflector\` and real handler functions with metadata, or stub \`getAllAndOverride\`.

An interceptor can be tested by calling \`intercept()\` with a fake \`CallHandler\`:

\`\`\`ts
const next: CallHandler = { handle: () => of({ id: 1 }) };
const result = await firstValueFrom(interceptor.intercept(fakeContext({}), next) as Observable<unknown>);
expect(result).toEqual({ data: { id: 1 } });
\`\`\`

For a timeout interceptor, return \`never()\` or a delayed stream from \`handle()\` and use fake timers. For a filter, pass a fake \`ArgumentsHost\` whose response records \`status()\` and \`json()\`, or test it end to end.

### End-to-end tests and overrides

\`Test.createTestingModule\` builds the application, and \`overrideGuard()\`, \`overrideInterceptor()\`, \`overridePipe()\` and \`overrideFilter()\` replace components, for example to disable authentication in tests that focus on other behavior:

\`\`\`ts
const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
  .overrideGuard(AdminGuard)
  .useValue({ canActivate: () => true })
  .compile();
const app = moduleRef.createNestApplication();
await app.init();
await request(app.getHttpServer()).get('/admin').expect(200);
\`\`\`

A global guard registered with \`APP_GUARD\` is overridden by its class as well. The end-to-end test must register the same global pipes, filters and middleware as \`main.ts\`, because \`main.ts\` is not executed by the test. Moving global registration into modules with \`APP_*\` tokens avoids forgetting them in tests.

Lab output:

\`\`\`text
unit admin: true
unit user: false
e2e user: 403
e2e admin: 200
e2e overridden, user: 200
\`\`\`

Good end-to-end checks for this topic: a protected route returns 401 without a token and 403 with the wrong role; a validation error and an unexpected error both return the same error shape with a request ID; and the unexpected error body does not contain the internal message.

---
## 15. Bridge to your experience: NestJS in Book Finder and Memora

Your public GitHub account has two NestJS backends with pipeline components. Everything below was checked in the code on the default branch.

**Book Finder (\`book-finder-backend\`, NestJS 10)**

- Authentication uses a \`JwtAuthGuard\` that extends \`AuthGuard('jwt')\` from \`@nestjs/passport\`. It is applied with \`@UseGuards(JwtAuthGuard)\` on controllers and on individual routes across the genre, status, author, list, publisher, book and user controllers. This is the guard layer from chapter 5, used for authentication.
- You can tell this as an **improvement story**: per-controller and per-route binding is explicit, and anyone reading a controller can see that it is protected. As the API grows, though, protection depends on every developer remembering to add \`@UseGuards()\`; a new controller or route where it is forgotten becomes public. The improvement is to make the API **secure by default**: register the authentication guard globally with \`APP_GUARD\`, and mark the few open routes with \`@Public()\`, which the guard reads through \`Reflector.getAllAndOverride()\` (chapter 5). The existing controllers keep the same authentication, and forgetting a decorator now leaves a route protected instead of exposing it.
- \`main.ts\` registers \`app.useGlobalFilters(new HttpExceptionFilter())\` and \`app.useGlobalPipes(new ValidationPipe())\`. The filter is decorated with \`@Catch(HttpException)\`, reads \`request.url\`, and returns \`{ statusCode, timestamp, path, ...errorResponse }\`.
- The filter catches only \`HttpException\`. Errors that are not an \`HttpException\` fall back to Nest's default filter. For an unexpected error, that default filter returns a generic \`500\` with \`{ "statusCode": 500, "message": "Internal server error" }\`, so no internal details leak. This was verified in a lab app with the same kind of filter: an \`HttpException\` got the custom body, and a plain \`Error\` containing a fake secret got \`500 {"statusCode":500,"message":"Internal server error"}\`. The only gap is the **missing request ID**: neither the custom body nor the default one carries it, which makes it harder to connect a client's error to the server log. Adding a request ID to every error, for example with one catch-all global filter like the one in chapter 9, would close that gap. The filter is created with \`new\` in \`main.ts\`, which is fine while it has no dependencies; \`APP_FILTER\` would allow injecting a logger or configuration.

**Memora (\`memora-chat\`, \`packages/backend\`, NestJS 11)**

- \`JwtAuthGuard\` extends \`AuthGuard('jwt')\` and overrides \`handleRequest\` to throw \`UnauthorizedException('Credenciais inválidas')\` when Passport reports an error or no user. The comment in the code notes that Passport reports a failed JWT as \`false\`, which a \`== null\` check would accept. Controllers such as chat, users and user memory apply it with \`@UseGuards(JwtAuthGuard)\`.
- \`main.ts\` registers \`app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))\` (see Q20) and \`app.useGlobalInterceptors(new TimeoutInterceptor(60000))\`.
- \`TimeoutInterceptor\` is the pattern from chapter 7: \`next.handle().pipe(timeout(this.timeoutMs), catchError(...))\`, mapping \`TimeoutError\` to \`RequestTimeoutException\` and rethrowing other errors. It also skips the timeout for the streaming route \`/send/stream\`, because server-sent events can last longer than a normal request. Skipping \`/send/stream\` is the right choice: a global timeout must account for streaming endpoints, and Memora's streaming path accepts its own \`AbortSignal\`.
- Returning a timeout response, whether Memora's own 408 or a 504, does **not** cancel an LLM call already in progress. The user sees an error, but the provider can keep generating tokens, so the request keeps costing money and holding resources. Memora's \`LlmService\` has a separate 60 second timeout for its own LLM requests, but the interceptor does not signal it. The improvement is to create an \`AbortController\` per request, pass its \`AbortSignal\` through the services down to the provider client (for example \`fetch(url, { signal })\`), and call \`abort()\` when the interceptor times out or the client disconnects. That is cooperative cancellation, like the \`AbortSignal\` used to stop a worker thread in Q11, chapter 7 ("Parallelism in Node: worker threads, cluster, child processes and queues"). In Go, the equivalent is passing \`context.Context\` through every layer to \`http.NewRequestWithContext\`, covered in Q17, chapter 4 ("Cancellation with \`context\` and \`NewRequestWithContext\`").
- It is registered with \`useGlobalInterceptors(new TimeoutInterceptor(60000))\`, so the timeout is passed in the constructor. If it needed configuration from \`ConfigService\`, \`APP_INTERCEPTOR\` with DI would be the better choice.

**EDGE.** At EDGE Innovation Center (UFAL), you work with NestJS, BullMQ and Redis, and you implemented PDF text extraction in a worker thread with time and memory limits inside a BullMQ processor. This connects to chapter 12: a BullMQ processor does not go through middleware, guards, interceptors, pipes or HTTP exception filters, so time limits, error handling and logging for a job are handled inside the processor and by BullMQ's retry behavior, not by the HTTP pipeline. Do not describe EDGE code beyond that sentence.

---

## 16. How to answer Q19 in an interview

When the interviewer asks: *"Can you explain the roles of middleware, guards, interceptors, pipes, and exception filters in NestJS? When would you use each one?"*, aim for a structured answer of about 90 seconds that covers the role of each component, the order, and one or two reasons for choosing a layer.

1. **Middleware**: runs first, with \`req\`, \`res\` and \`next\`. Use it for request IDs, request context with \`AsyncLocalStorage\`, raw request logging and third-party Express middleware. It does not know which handler will run.
2. **Guards**: run after middleware and decide whether the handler may run. They receive the \`ExecutionContext\`, so they know the handler and can read metadata such as \`@Roles()\`. Use them for authentication and authorization.
3. **Interceptors**: wrap pipes and the handler. Code before \`next.handle()\` runs on the way in, and RxJS operators on the returned observable run on the way out. Use them for timing and logging, response mapping, caching and timeouts.
4. **Pipes**: run just before the handler, once per argument, and transform or validate the arguments. Use them for \`ParseIntPipe\`, \`ValidationPipe\` and custom checks.
5. **Exception filters**: run only when an exception is unhandled, and turn it into a response. Use one global catch-all filter for a consistent, safe error shape.
6. **Order**: middleware, guards, interceptors before, pipes, handler, interceptors after, and filters on the error path. Within each kind: global, controller, route; interceptors unwind in reverse; filters are checked route, controller, global.

### Example spoken answer

> "Nest has five places for cross-cutting logic, and each one sits at a different point of the request.
>
> Middleware runs first. It gets req, res and next, like Express middleware, so I use it for things that don't depend on the route, like assigning a request ID, starting an AsyncLocalStorage context for the request, or logging. Middleware doesn't know which handler will run next.
>
> Guards run after middleware. A guard implements canActivate and receives the ExecutionContext, so it knows which handler and controller are about to run and can read metadata, for example roles set with a decorator. That's why guards are the right place for authentication and authorization. If a guard returns false, Nest throws a 403, and I throw UnauthorizedException myself when the user isn't authenticated.
>
> Interceptors wrap everything that comes after the guards. They receive a CallHandler, and next.handle() returns an observable of the handler's result. Code before handle runs on the way in, and operators like tap, map, timeout or catchError run on the way out. I use interceptors for timing and logging, for wrapping responses, for caching, and for timeouts.
>
> Pipes run just before the handler, for each argument. They transform or validate values, like ParseIntPipe for an id or ValidationPipe for a DTO body. If a pipe throws, the handler isn't called.
>
> Exception filters run only when an exception isn't handled. A global catch-all filter lets me return one consistent error shape with a request ID, and hide internal details for unexpected errors.
>
> The order is middleware, then guards, then interceptors on the way in, then pipes, then the handler, then interceptors on the way out in reverse order. If something throws, the exception filters handle it. Within each kind, global runs first, then controller, then route, except filters, which are checked from route to controller to global.
>
> One thing I'd add: I wouldn't put authorization in an interceptor just because it can access the request. Interceptors run after guards, and they don't even see errors thrown by guards, so authorization belongs in a guard."

### Connecting to your experience

You can add one or two sentences: "In Memora, a NestJS backend, I used a JWT guard from Passport on the protected controllers, and a global timeout interceptor that maps RxJS TimeoutError to RequestTimeoutException and skips the streaming route. In Book Finder, I registered a global filter for HttpException; other errors fall back to Nest's default filter, which returns a generic 500. If I revisited it, I would add a request ID to every error, and I would move authentication to a global guard with public routes marked explicitly, so the API is secure by default." Only say what the code shows.

### Common interviewer traps

- Saying pipes run before interceptors. Pipes run inside the interceptors, after their "before" code.
- Saying filters run in global, controller, route order. Filters are checked from the route outward.
- Expecting an interceptor to log or transform errors from guards.
- Expecting a route or controller filter to handle an error thrown in middleware.
- Declaring a catch-all filter after a specific filter at the same level, which makes the catch-all take over.
- Using \`res.status().json()\` in middleware on Fastify.
- Thinking a timeout interceptor cancels the handler's work.
- Expecting controller guards or the HTTP pipeline to apply to BullMQ processors.
- Registering a global guard with \`useGlobalGuards(new Guard())\` and expecting dependency injection.`,
  sources: [
    {
      "title": "NestJS docs: Request lifecycle",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/faq/request-lifecycle",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Middleware",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/middleware",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Guards",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/guards",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Interceptors",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/interceptors",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Pipes",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/pipes",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Exception filters",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/exception-filters",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Execution context (ArgumentsHost, ExecutionContext, Reflector)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/fundamentals/execution-context",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Custom route decorators",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/custom-decorators",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Async Local Storage",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/recipes/async-local-storage",
      "type": "doc"
    },
    {
      "title": "NestJS docs: HTTP adapters (Express, Fastify and Node adapter, Fastify middleware)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/http/performance",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Migration guide (NestJS 12 changes, errorCode)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/migration-guide",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Queues (BullMQ processors)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/techniques/queues",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Authorization",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/security/authorization",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Authentication",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/security/authentication",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Unit testing (overrideGuard and related methods)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/fundamentals/testing",
      "type": "doc"
    },
    {
      "title": "NestJS docs: Hybrid application",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/faq/hybrid-application",
      "type": "doc"
    },
    {
      "title": "NestJS releases (versions 12.x and 11.x)",
      "author": "NestJS on GitHub",
      "url": "https://github.com/nestjs/nest/releases",
      "type": "doc"
    },
    {
      "title": "NestJS source: router-execution-context.ts",
      "author": "NestJS on GitHub",
      "url": "https://github.com/nestjs/nest/blob/master/packages/core/router/router-execution-context.ts",
      "type": "doc"
    },
    {
      "title": "RxJS: timeout",
      "author": "RxJS",
      "url": "https://rxjs.dev/api/operators/timeout",
      "type": "doc"
    },
    {
      "title": "RxJS: catchError",
      "author": "RxJS",
      "url": "https://rxjs.dev/api/operators/catchError",
      "type": "doc"
    },
    {
      "title": "RxJS guide: Operators",
      "author": "RxJS",
      "url": "https://rxjs.dev/guide/operators",
      "type": "doc"
    },
    {
      "title": "Node.js: Asynchronous context tracking (AsyncLocalStorage)",
      "author": "OpenJS Foundation",
      "url": "https://nodejs.org/api/async_context.html",
      "type": "doc"
    },
    {
      "title": "RFC 9457: Problem Details for HTTP APIs",
      "author": "IETF",
      "url": "https://www.rfc-editor.org/rfc/rfc9457.html",
      "type": "doc"
    },
    {
      "title": "BullMQ docs: Workers",
      "author": "BullMQ",
      "url": "https://docs.bullmq.io/guide/workers",
      "type": "doc"
    },
    {
      "title": "@nestjs/bullmq source repository",
      "author": "NestJS on GitHub",
      "url": "https://github.com/nestjs/bull",
      "type": "doc"
    },
    {
      "title": "Fastify docs: Middleware",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Reference/Middleware/",
      "type": "doc"
    },
    {
      "title": "nestjs-cls",
      "author": "Papooch",
      "url": "https://papooch.github.io/nestjs-cls/",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "Nest.js Crash Course #7 - Guards",
      "channel": "Net Ninja",
      "url": "https://www.youtube.com/watch?v=shw2sctnDe8",
      "duration": "5:26"
    },
    {
      "title": "Nest.js Crash Course #6 - Pipes",
      "channel": "Net Ninja",
      "url": "https://www.youtube.com/watch?v=dxPZzkXX9GE",
      "duration": "6:01"
    },
    {
      "title": "Nest.js Crash Course #5 - Exception Handling",
      "channel": "Net Ninja",
      "url": "https://www.youtube.com/watch?v=LIqItrgFLrw",
      "duration": "5:07"
    },
    {
      "title": "Kamil Myśliwiec — Revealing framework fundamentals: NestJS behind the curtain",
      "channel": "HolyJS",
      "url": "https://www.youtube.com/watch?v=jo-1EUxMmxc",
      "duration": "59:27"
    }
  ],
  interviewQuestion: {
    question: "Can you explain the roles of middleware, guards, interceptors, pipes, and exception filters in NestJS? When would you use each one?",
    tips: `- Middleware atua antes do handler e pode cuidar de tarefas como correlação da requisição e preparação de contexto.
- Guards decidem se a execução está autorizada, com acesso ao contexto de execução e aos metadados da rota.
- Pipes validam e transformam argumentos recebidos pelo handler.
- Interceptors envolvem a execução e podem medir duração ou transformar respostas; exception filters traduzem exceções não tratadas em respostas apropriadas.
- Explique o fluxo geral: middleware, guards, interceptors na entrada, pipes, handler e retorno pelos interceptors. Filtros entram no caminho de exceções não tratadas.
- Use exemplos concretos sem colocar autorização em um interceptor só porque ele também acessa a requisição.`,
  },
  followUps: [
    {
      "question": "What is the exact order of the NestJS request pipeline?",
      "answerOutline": "- Incoming request, then middleware (global, then module-bound), then guards (global, controller, route), then interceptors on the way in (global, controller, route), then pipes (global, controller, route, parameter), then the handler.\n- On the way out, interceptors run in reverse: route, controller, global.\n- If an exception is unhandled, filters are checked route, controller, then global, and the first filter that matches the exception type handles it.\n- Guards run before interceptors, and pipes run inside the interceptors, because the route function awaits the guards and then calls the interceptors with a handler that applies pipes and calls the controller method."
    },
    {
      "question": "What is the difference between middleware and a guard for authentication?",
      "answerOutline": "- Middleware sees `req`, `res` and `next`, but not the handler that will run. It suits token checks that attach `req.user`, request IDs and context.\n- A guard receives the `ExecutionContext`, so it knows the handler and controller and can read metadata such as `@Roles()` or `@Public()`. Authorization belongs in guards.\n- A global guard with `@Public()` is safer than middleware exclusions by path, and guards also run in microservice and WebSocket contexts.\n- Errors thrown in middleware reach only global filters, while errors from guards can be handled by route and controller filters too."
    },
    {
      "question": "How do you implement role-based authorization in NestJS?",
      "answerOutline": "- Create a `@Roles()` decorator with `Reflector.createDecorator<string[]>()` or `SetMetadata`, and put it on controllers or handlers.\n- Write a `RolesGuard` that reads the metadata with `reflector.getAllAndOverride(Roles, [context.getHandler(), context.getClass()])`, so method roles override controller roles.\n- Read `req.user`, set by an authentication guard that runs before it, and throw `ForbiddenException` if none of the user's roles match.\n- Register the authentication guard and then the roles guard globally with `APP_GUARD`, and mark public routes with `@Public()`. Every guard that should skip public routes must check that metadata."
    },
    {
      "question": "Why would you register a global guard with APP_GUARD instead of useGlobalGuards?",
      "answerOutline": "- `useGlobalGuards(new RolesGuard())` runs outside any module, so the instance cannot use dependency injection; you must pass dependencies yourself.\n- `{ provide: APP_GUARD, useClass: RolesGuard }` lets Nest create the guard through the container, so it can inject `Reflector`, services or configuration.\n- The guard is global regardless of the module that registers it. The same applies to `APP_INTERCEPTOR`, `APP_PIPE` and `APP_FILTER`.\n- Registering global components in modules also means end-to-end tests get them automatically, without repeating `main.ts`."
    },
    {
      "question": "Do interceptors see errors thrown by guards?",
      "answerOutline": "- No. Guards run before interceptors, and if a guard returns false or throws, the interceptors never start.\n- Interceptors can see errors from pipes, the handler and services, through `catchError` or `tap` with an error callback.\n- Access logs that must include 401 and 403 responses belong in middleware, for example with a listener on the response `finish` event.\n- Exception filters see errors from all of these layers, which is why the final error shape belongs in a filter."
    },
    {
      "question": "How does a timeout interceptor work, and does it cancel the handler?",
      "answerOutline": "- `next.handle().pipe(timeout(ms), catchError(...))` fails with `TimeoutError` if the handler does not emit in time, and `catchError` maps it to `RequestTimeoutException` (408) or another status, rethrowing other errors unchanged.\n- It does not cancel the work. In the lab, the client got the error after about 208 ms, but the 600 ms handler still finished later.\n- Real cancellation needs the underlying work to support it, for example an `AbortSignal`.\n- Streaming endpoints such as server-sent events may need to skip a global timeout."
    },
    {
      "question": "In which order are exception filters checked, and what happens with several filters at one level?",
      "answerOutline": "- Filters are checked from the lowest level: route, then controller, then global. Nest builds the global, controller, route list and reverses it.\n- At the same level, the filter declared last is checked first because of that reversal.\n- The first filter whose `@Catch()` list is empty or matches the exception type handles it, and no other filter sees the same exception.\n- So a catch-all filter should be declared before a specific filter at the same level; otherwise the catch-all handles everything."
    },
    {
      "question": "How do you return safe and consistent error responses?",
      "answerOutline": "- Use one global catch-all filter that handles `HttpException` and unknown errors.\n- For `HttpException`, return its status, a stable code (such as `errorCode`, available since NestJS 12.0) and its message.\n- For unknown errors, return 500 with a generic message, and log the real error with its stack once, together with the request ID.\n- Include the request ID in every error body so support can find the log entry. Never include stack traces, SQL, connection strings or upstream error objects. This is the same principle as the HTTP edge in Go (see Q16)."
    },
    {
      "question": "What is the difference between ExecutionContext and ArgumentsHost?",
      "answerOutline": "- `ArgumentsHost` wraps the handler arguments and works across transports: `getType()`, `switchToHttp()`, `switchToRpc()`, `switchToWs()`. Exception filters receive an `ArgumentsHost`.\n- `ExecutionContext` extends it and adds `getHandler()` and `getClass()`, which give the handler method and the controller class, used to read metadata.\n- Guards and interceptors receive an `ExecutionContext`; pipes receive the argument value and `ArgumentMetadata` instead.\n- Filters therefore cannot read route metadata through `getHandler()`."
    },
    {
      "question": "How do pipes run when several are bound, including parameter pipes?",
      "answerOutline": "- Global, controller and route pipes run for each handler argument, in that order.\n- Parameter pipes run after them, and when several parameters have pipes, the last parameter is processed first and the first parameter last.\n- Pipes on the same parameter run in the order listed, for example `DefaultValuePipe` before `ParseIntPipe`.\n- If a pipe throws, the handler is not called. Details of `ValidationPipe` are in Q20."
    },
    {
      "question": "How do you keep a request ID available in services without passing it everywhere?",
      "answerOutline": "- Use `AsyncLocalStorage`: middleware creates a request ID and calls `als.run({ requestId }, () => next())`.\n- Any singleton service, guard, interceptor or filter later in the same request reads `als.getStore()`.\n- Prefer `run()` over `enterWith()`, which is experimental.\n- Jobs and messages do not pass through HTTP middleware, so open a store at their entry point. See Q3 and Q4 for how `AsyncLocalStorage` works and how it compares with request-scoped providers."
    },
    {
      "question": "Do guards, interceptors and pipes apply to BullMQ processors?",
      "answerOutline": "- No, per the `@nestjs/bullmq` 12.1.0 source. It registers a worker whose processor function is the processor's `process` method, without the guards, interceptors or pipes consumers.\n- Guards, interceptors and pipes are enhancers for controllers, gateways and microservice handlers. A processor is a plain provider, so Nest does not wrap it in that pipeline.\n- An error thrown by a processor fails the job, and BullMQ decides retries; it is not turned into an HTTP response by exception filters.\n- Cross-cutting logic for jobs goes in the processor or helpers, and correlation IDs must be carried in the job data.\n- Microservice message handlers are different: they do go through guards, interceptors, pipes and filters, and `getType()` returns `'rpc'`."
    },
    {
      "question": "What changes in middleware when you use Fastify?",
      "answerOutline": "- Fastify middleware receives the raw `req` and `res`. The raw response has no `status()` or `json()`, so calling them fails with 500. Throw an exception instead.\n- On Fastify, `req.body` and `req.params` are `undefined` in middleware, because it runs before body parsing and routing data is not attached to the raw request.\n- A plain string path in `forRoutes()` matches subpaths on Express and the Node adapter, but only the exact path on Fastify.\n- Guards, interceptors and filters get Fastify's request and reply wrappers, and filters use `reply.send()`."
    },
    {
      "question": "How do you test a guard?",
      "answerOutline": "- Unit test: instantiate the guard and pass a fake `ExecutionContext` whose `switchToHttp().getRequest()` returns the headers or user you want, and check the returned boolean or the thrown exception.\n- For roles guards, use a real `Reflector` with handlers that have the metadata, or stub the `Reflector`.\n- End-to-end test: send requests without a token, with the wrong role and with the right role, and check 401, 403 and 200.\n- Use `overrideGuard()` in `Test.createTestingModule` to replace a guard when testing other behavior."
    },
    {
      "question": "Can an interceptor skip the route handler?",
      "answerOutline": "- Yes. If it returns another observable, such as `of(cachedValue)`, without calling `next.handle()`, the pipes and the handler do not run. This is how a cache interceptor works.\n- Guards have already run at that point, so a cached response is still protected by authorization.\n- If an interceptor calls `next.handle()` but does not return or subscribe to the stream properly, the response can hang or behave unexpectedly, so always return the observable chain."
    },
    {
      "question": "Per-controller guard or global guard with opt-out?",
      "answerOutline": "- A per-controller or per-route `@UseGuards()` is explicit: reading the controller shows that it is protected. Public routes need no annotation.\n- Its weakness grows with the API: if a new controller or route forgets the guard, it becomes public.\n- A global guard registered with `APP_GUARD` is **secure by default**. It reads `@Public()` metadata with `Reflector.getAllAndOverride()`, checking the handler first and then the controller, and skips authentication only for routes that opt out.\n- `APP_GUARD` also gives the guard dependency injection, which `useGlobalGuards(new Guard())` does not.\n- To migrate, register the global guard, mark the routes that are meant to be public, remove the redundant per-controller bindings, and add end-to-end tests that check a protected route returns 401 without credentials and a public route returns 200.\n- For other contexts that the global guard covers, such as microservices or WebSockets, check `context.getType()` and decide explicitly how to handle them."
    }
  ],
  exercise: `## Exercise: Build the pipeline and prove the order

Build a small NestJS app (NestJS 12) with one controller and log every step.

### Part 1: Order
1. Add a request ID middleware with \`app.use()\` and a module middleware with \`MiddlewareConsumer\`.
2. Bind two guards, two interceptors and one pipe at each level: global (\`APP_GUARD\`, \`APP_INTERCEPTOR\`, \`APP_PIPE\`), controller and route. Each logs its name, and interceptors log "before" and "after".
3. Call the route and write down the order. Check it against chapter 2.
4. Make the handler throw, and check that interceptors see the error on the way out in reverse order.

### Part 2: Filters
1. Bind catch-all filters at route, controller and global level, and throw in the handler. Which filter answers?
2. Throw from a middleware on a route that has a route filter. Which filter answers?
3. Bind \`@UseFilters(CatchAllFilter, HttpExceptionFilter)\` and then the reverse order on two routes, throw an \`HttpException\`, and explain the result.

### Part 3: Guards and interceptors
1. Implement a global \`AuthGuard\` with \`@Public()\` and a \`RolesGuard\` with \`@Roles()\`, registered with \`APP_GUARD\`.
2. Test no token (401), wrong role (403), right role (200) and a public route (200).
3. Make a guard throw on a route with an interceptor that logs errors, and confirm that the interceptor does not run.

### Part 4: Timeout and safe errors
1. Write a timeout interceptor with \`timeout()\` and \`catchError()\`, and a handler that waits longer than the limit. Record when the client gets the error and when the handler finishes.
2. Write a global catch-all filter that returns \`{ statusCode, error, message, requestId }\`, logs unknown errors with the request ID, and never returns internal messages.
3. Throw an \`Error\` containing a fake secret and check that the response does not include it.

### Part 5: Tests
1. Unit test the roles guard with a fake \`ExecutionContext\`.
2. Write end-to-end tests with supertest for 401, 403 and the error shape, and use \`overrideGuard()\` in one test.

### What "done" looks like
- The logged order matches middleware, guards, interceptors before, pipes, handler, interceptors after, with filters only on errors.
- You can explain why filters are checked in reverse order and why interceptors do not see guard errors.
- Every error response has the same shape and a request ID, and unexpected errors do not leak internals.
- You can give the 90-second answer to Q19 with one concrete example per layer.`,
  checklist: [
    {
      "id": "c1",
      "label": "Order the pipeline: middleware, guards, interceptors before, pipes, handler, interceptors after, filters on errors"
    },
    {
      "id": "c2",
      "label": "Explain global, controller and route order, reverse order for interceptors on the way out, and route, controller, global order for filters"
    },
    {
      "id": "c3",
      "label": "Put authentication and authorization in guards using `ExecutionContext` and `Reflector` metadata, and explain why not middleware or interceptors"
    },
    {
      "id": "c4",
      "label": "Use interceptors for timing, response mapping, caching and timeouts with RxJS, and know that they do not see guard errors or cancel handler work"
    },
    {
      "id": "c5",
      "label": "Write a global catch-all filter with a consistent, safe error shape and a request ID"
    },
    {
      "id": "c6",
      "label": "Choose `APP_*` providers when a global component needs dependency injection, and know how the pipeline differs for BullMQ processors and Fastify middleware"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q19 and connect it to your NestJS projects without inventing details"
    }
  ],
  sourceQuestion: 19,
};
