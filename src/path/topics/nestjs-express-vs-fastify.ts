import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-express-vs-fastify",
  moduleId: "node-nestjs",
  title: "Express vs Fastify under NestJS",
  summary: "Know the default Express platform, when Fastify’s throughput matters, and middleware trade-offs.",
  status: "researched",
  reading: `## 1. What Q12 asks, and the mental model behind it

The question is: *"When building APIs with NestJS, what are the differences between Express and Fastify underlying platforms, and when would you switch?"*

It tests three things at once:

1. **Do you know that Nest is not an HTTP server?** Nest organizes your application (modules, dependency injection, controllers, guards, pipes, interceptors, filters), but it hands the actual HTTP work to a library underneath. By default that library is Express.
2. **Do you know where the abstraction leaks?** Most Nest code is the same on both platforms, but some code touches the platform's own request and response objects, and that code can break when you switch.
3. **Can you reason about performance honestly?** "Fastify is faster" is true for the framework overhead, but a senior answer says when that overhead matters and when it is hidden by the database or other I/O.

The short version of a good answer: Nest runs on top of an HTTP adapter. Express is the default and gives you the largest middleware ecosystem. Fastify has lower per-request overhead, a radix-tree router and optional schema-based JSON serialization, and it uses plugins instead of Express middleware. Switching is worth it when framework overhead is a measured bottleneck, or when you want Fastify-specific features. The cost is migration risk in middleware, in \`@Res()\` handlers, in uploads and in a few defaults such as body size limits and CORS. And there is a third option, the Node adapter (\`NodeAdapter\`), which Nest recommends since v12.3 and plans to make the default in v13 (chapter 2). It changes the performance comparison.

---

## 2. The HTTP adapter abstraction

### What an adapter is

The NestJS documentation says: "Nest doesn't talk to an HTTP server directly. It goes through an **HTTP adapter**, whose primary job is to proxy middleware and handlers to the appropriate library-specific implementations." Because of this, "your controllers, providers, guards, pipes, and filters run unchanged on each of the adapters", and you can migrate from one to another.

In NestJS 12.8 there are three official adapters:

| Adapter | Package | Built on |
| --- | --- | --- |
| \`ExpressAdapter\` | \`@nestjs/platform-express\` | Express (the default) |
| \`FastifyAdapter\` | \`@nestjs/platform-fastify\` | Fastify |
| \`NodeAdapter\` | \`@nestjs/platform-node\` | Node.js \`node:http\` directly (recommended since v12.3, planned as the default in v13) |

The versions used throughout this course, checked on npm: **NestJS 12.8.0**, which depends on **Express 5.3.0** in \`@nestjs/platform-express\` and on **Fastify 5.12.10** in \`@nestjs/platform-fastify\`. NestJS 12 packages are ESM-only.

Each adapter extends \`AbstractHttpAdapter\` from \`@nestjs/core\`. That base class defines the operations Nest needs from any HTTP library: register a route for each method, register middleware, send a reply, set a status, redirect, read the request URL and method, check whether headers were sent, enable CORS, serve static assets, and so on. Nest's router calls these methods and never calls Express or Fastify directly. You can see this in the source: \`packages/core/adapters/http-adapter.ts\` declares the contract, and \`packages/platform-express/adapters/express-adapter.ts\` and \`packages/platform-fastify/adapters/fastify-adapter.ts\` implement it. The Fastify adapter is more than twice as long as the Express one (about 2,700 lines against about 1,200 in 12.8.0), mostly because it has to translate Nest's Express-style conventions (middleware paths, route matching, error shapes) into Fastify's model.

### Choosing the adapter

If you call \`NestFactory.create(AppModule)\` without a second argument, Nest uses Express. To use Fastify, install \`@nestjs/platform-fastify\` and pass an adapter:

\`\`\`typescript
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
\`\`\`

The generic \`NestFastifyApplication\` matters: methods that exist only on Fastify, such as \`app.register()\` for plugins and \`app.inject()\` for tests, are only typed when you pass it. The Express equivalent is \`NestExpressApplication\`.

**A deployment trap:** by default Fastify listens only on \`localhost\`. The NestJS docs say so explicitly and recommend passing \`'0.0.0.0'\` as the second argument of \`listen()\`. In a container, a server bound to \`127.0.0.1\` is not reachable from outside the container, so an app that worked on Express can look "down" after switching to Fastify even though it started without errors. In the lab, \`app.listen(port)\` on Fastify bound to \`127.0.0.1\` and \`::1\`, while the same call on Express bound to all interfaces (\`*\`).

### The third adapter: \`NodeAdapter\`

This is new and worth knowing, because it changes the usual "Express vs Fastify" framing. The NestJS 12 documentation says: "Starting with NestJS v12.3, we recommend the \`NodeAdapter\`", and "In NestJS v13, the \`NodeAdapter\` will become the default." Nest still uses Express when you don't pass an adapter, so the Node adapter is opt-in for now.

The Node adapter runs Nest directly on \`node:http\`. Its request and response objects add the Express-style helpers (\`res.status()\`, \`res.json()\`, \`req.get()\`, \`res.cookie()\` and others), so most Express middleware and most code written for the Express adapter work on it unchanged. It deliberately differs from Express in a few places, and several of those follow Fastify: routes are matched by specificity rather than registration order, paths are case-sensitive, and a string returned from a handler is sent as \`text/plain\`.

For Q12, the practical consequence is this: if the reason to switch is raw throughput, the Node adapter is the option Nest itself recommends since v12.3 (planned as the default in v13), and it keeps Express compatibility. Fastify remains the right choice when you want Fastify's own ecosystem: its plugins, route constraints, schema-based serialization, or the Mercurius GraphQL driver. Say this only as context; the interview question is about Express and Fastify.

### What stays the same on both adapters

Everything that Nest implements itself is platform-independent:

- Modules, providers and dependency injection (see Q4, dependency injection, scopes and lifecycle).
- Controllers, route decorators, \`@Body()\`, \`@Param()\`, \`@Query()\` and \`@Headers()\`.
- Guards, pipes (including \`ValidationPipe\` and DTO validation, see Q20), interceptors and exception filters.
- The request lifecycle order: middleware, guards, interceptors, pipes, handler, and interceptors again on the way out (see Q19, the request pipeline).
- Returning a value from a handler: Nest serializes it and sends it, on both platforms.
- \`StreamableFile\`, \`@HttpCode()\`, \`@Header()\`, \`@Redirect()\`, versioning and global prefixes, with small differences noted later.

The lab confirmed the basics. The same module, with a JSON \`GET\`, a \`POST\` validated by a global \`ValidationPipe\`, and a \`GET\` that waits 20 ms, ran on both adapters without changes. A valid \`POST /users\` returned 201 with the same body on both, and an invalid one returned the same 400 with the same validation messages on both.

---

## 3. Request and response objects: where the platform shows through

### Three different objects

The most common source of confusion is that "the request" is not the same object everywhere.

| Where | Express adapter | Fastify adapter |
| --- | --- | --- |
| Middleware registered with \`MiddlewareConsumer\` or \`app.use()\` | Express \`Request\` and \`Response\` | Node's raw \`IncomingMessage\` and \`ServerResponse\` |
| \`@Req()\` in a controller, guards, interceptors, filters (\`switchToHttp().getRequest()\`) | Express \`Request\` | Fastify \`FastifyRequest\` (wrapper) |
| \`@Res()\` in a controller, \`switchToHttp().getResponse()\` | Express \`Response\` | Fastify \`FastifyReply\` (wrapper) |

On Express, all three rows are the same kind of object, because Express adds its helpers directly to Node's request and response. On Fastify, middleware runs **before** Fastify wraps the Node objects, so middleware receives the raw Node objects. Handlers, guards, interceptors and filters run later and receive Fastify's wrappers, \`FastifyRequest\` and \`FastifyReply\`, which have a \`.raw\` property pointing to the Node object.

The lab showed this. A handler with \`@Req()\` printed \`IncomingMessage\` on Express and \`Request\` (Fastify's wrapper, with \`hasRaw: true\`) on Fastify. A middleware printed \`IncomingMessage\` on both, because on Fastify it gets the raw request.

### Middleware on Fastify

The NestJS docs describe the Fastify middleware behavior and list two differences that matter when porting middleware:

- **The raw \`res\` has no Express helpers** such as \`res.status()\` or \`res.json()\`. Calling them throws a \`TypeError\`, and the request fails with a 500. To reject a request from middleware, throw an exception such as \`new UnauthorizedException()\`, and the exceptions layer turns it into the matching response.
- **Middleware runs before Fastify parses the body, and the raw request has no route parameters**, so \`req.body\` and \`req.params\` are \`undefined\` inside it. Checks that need them, such as verifying a signed body, belong in a guard, which runs after both are available.

The lab reproduced both. A middleware that rejects requests with a header \`x-block\` like this:

\`\`\`typescript
@Injectable()
export class RejectMiddleware implements NestMiddleware {
  use(req: any, res: any, next: NextFunction) {
    if (req.headers['x-block']) {
      res.status(403).json({ message: 'blocked' });
      return;
    }
    next();
  }
}
\`\`\`

returned \`403 {"message":"blocked"}\` on Express. On Fastify it returned \`500 {"statusCode":500,"message":"Internal server error"}\`, and the log showed \`TypeError: res.status is not a function\`, thrown inside \`FastifyAdapter.runMiddleware\`. A second middleware that copied \`req.body\` and \`req.params\` into response headers saw \`req.params\` as \`null\` on Fastify, while on Express \`req.params\` existed (for a middleware applied with \`forRoutes('*')\` it held the wildcard match, not named route parameters).

A portable version of the rejecting middleware throws instead of writing the response:

\`\`\`typescript
@Injectable()
export class RejectMiddleware implements NestMiddleware {
  use(req: IncomingMessage, res: ServerResponse, next: NextFunction) {
    if (req.headers['x-block']) {
      throw new ForbiddenException('blocked');
    }
    next();
  }
}
\`\`\`

Only **global** exception filters catch exceptions thrown from middleware, because middleware runs before a route handler is selected. That rule is the same on both adapters (see Q19).

### How Nest runs Express-style middleware on Fastify: \`@fastify/middie\`

Fastify has no middleware of its own. Since Fastify 3, middleware support comes from plugins: \`@fastify/middie\`, which supports simple Express-style middleware, or \`@fastify/express\`, which aims at fuller Express compatibility. \`@nestjs/platform-fastify\` depends on \`@fastify/middie\` and registers it for you, unless you pass \`skipMiddie: true\` to the adapter.

Middie runs middleware on the raw Node request and response, which is why the helpers are missing. Nest adds its own path matching on top, because Nest middleware paths follow Express conventions. Two differences in path matching are documented:

- **Subpaths.** With Express (and the Node adapter), \`forRoutes('cats')\` also runs the middleware for subpaths such as \`/cats/breed\`. With Fastify, it matches only \`/cats\`. To match a path and its subpaths on every adapter, the docs recommend putting the slash inside the optional wildcard: \`forRoutes('cats/{/*splat}')\`.
- The lab confirmed it. With \`consumer.apply(Mw).forRoutes('cats')\`, a request to \`/cats/5\` ran the middleware on Express (the response had the \`x-mw\` header) but not on Fastify.

This kind of difference is silent: nothing throws, the middleware simply does not run. An authentication or logging middleware that stops covering subpaths after a migration is a real risk, so test middleware coverage explicitly.

### \`@Res()\` and library-specific mode

\`@Res()\` (alias \`@Response()\`) injects the platform's response object. The NestJS docs warn that when you inject it, Nest switches that handler to **library-specific mode**: you become responsible for sending the response, and if you don't, the request hangs. With \`@Res({ passthrough: true })\`, Nest still sends the returned value, and you can only adjust things like headers or the status.

Because \`@Res()\` gives you the platform object, code written against Express breaks on Fastify:

| Code in a handler with \`@Res() res\` | Express | Fastify |
| --- | --- | --- |
| \`res.status(200).json({...})\` | works | \`TypeError: res.status(...).json is not a function\`, 500 |
| \`res.setHeader(...); res.end(...)\` | works | \`TypeError: res.setHeader is not a function\`, 500 |
| \`res.code(200).send({...})\` | no \`code\` method | works |
| \`res.raw.setHeader(...); res.raw.end(...)\` | no \`raw\` property | works |

On Fastify, \`@Res()\` is the \`FastifyReply\`. It uses \`reply.code()\` or \`reply.status()\` (both exist on the reply) and \`reply.send()\`, and \`reply.header()\` instead of \`setHeader\`. The Node response is \`reply.raw\`.

The lab also ran a simplified copy of a real streaming handler from Memora, which uses \`@Res() res: Response\` typed as the Express response and calls \`res.setHeader()\`, \`res.flushHeaders()\`, \`res.write()\` and \`res.end()\`. It streamed \`text/event-stream\` correctly on Express. On Fastify it failed with \`TypeError: res.setHeader is not a function\` and a 500. A portable version takes the Node response from \`res.raw ?? res\` and works on both:

\`\`\`typescript
@Get('stream')
async stream(@Res() res: any) {
  const raw = res.raw ?? res; // FastifyReply has .raw; Express Response does not
  raw.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  raw.flushHeaders();
  raw.write('event: token\\ndata: "hello"\\n\\n');
  raw.end();
}
\`\`\`

A better long-term option is to avoid \`@Res()\` where you can. Nest supports returning a \`StreamableFile\` or using \`@Sse()\` for server-sent events, and those work on every adapter. When you do need the raw stream, \`res.raw ?? res\` keeps one handler working on both platforms.

### Redirects

Fastify handles redirects slightly differently. With \`@Res()\`, set the status first and then redirect:

\`\`\`typescript
@Get()
index(@Res() res: FastifyReply) {
  res.status(302).redirect('/login');
}
\`\`\`

Without \`@Res()\`, returning from a handler with \`@Redirect()\` is platform-independent.

### Other small differences worth knowing

- **Route order.** Express matches routes in registration order, so a \`@Get(':id')\` declared before \`@Get('mine')\` can shadow it. Fastify's router ranks routes by specificity. The lab declared \`@Get(':id')\` in one controller and \`@Get('mine')\` in a controller registered after it: \`GET /cats/mine\` returned \`{"route":":id"}\` on Express and \`{"route":"mine"}\` on Fastify. NestJS 12 adds opt-in route conflict options, but they only change behavior on order-sensitive adapters such as Express.
- **Case sensitivity.** Fastify matches paths case-sensitively by default. Express is case-insensitive by default.
- **Query strings.** Both parse query strings into flat keys by default. For nested objects, Express uses \`app.set('query parser', 'extended')\`, while Fastify uses the \`querystringParser\` router option in the adapter.
- **Sub-domain routing.** Nest's \`@Controller({ host: ... })\` is not supported on Fastify, because Fastify does not support nested routers. The docs say to use Express or the Node adapter if you rely on it.
- **Keep-alive and timeouts.** Node's defaults are a \`keepAliveTimeout\` of 5 seconds and a \`requestTimeout\` of 300 seconds, and Express keeps them. Fastify sets \`keepAliveTimeout\` to 72 seconds and \`requestTimeout\` to no limit. Behind a load balancer, the server's keep-alive timeout should be longer than the proxy's idle timeout, otherwise the proxy can reuse a connection that the server is closing and return 502.
- **ETag.** Express adds a weak \`ETag\` to responses by default. Fastify does not.

---

## 4. Platform packages: uploads, cookies, sessions, security headers, CORS, compression and raw bodies

Most Nest recipes that rely on Express packages have a Fastify equivalent. NestJS 12 also added built-in, adapter-independent APIs for some of them, which reduces the migration work.

### File uploads: Multer vs \`@fastify/multipart\`

On Express, Nest's upload interceptors are based on **Multer**. On Fastify, the same interceptors exist in \`@nestjs/platform-fastify/multipart\`, backed by **\`@fastify/multipart\`**. The docs say the decorators and pipes work unchanged and only the import path changes:

\`\`\`typescript
import {
  FileInterceptor,
  MaxFileSizeValidator,
  ParseFilePipe,
  UploadedMultipartFile,
} from '@nestjs/platform-fastify/multipart';

@Post('upload')
@UseInterceptors(FileInterceptor('file'))
uploadFile(
  @UploadedFile(
    new ParseFilePipe({
      validators: [new MaxFileSizeValidator({ maxSize: 1_000_000 })],
    }),
  )
  file: UploadedMultipartFile,
) {
  return { size: file.size };
}
\`\`\`

Points that matter in practice:

- \`FileInterceptor\`, \`FilesInterceptor\`, \`FileFieldsInterceptor\`, \`AnyFilesInterceptor\` and \`NoFilesInterceptor\` keep the same names, arguments and options. \`MulterModule\` becomes \`MultipartModule\`, and \`Express.Multer.File\` becomes \`UploadedMultipartFile\`, which has the same shape.
- The interceptors from \`@nestjs/platform-fastify/multipart\` only work with \`FastifyAdapter\`. With Express, keep importing them from \`@nestjs/platform-express\`.
- **Size limits differ.** \`@fastify/multipart\` uses the Fastify \`bodyLimit\` (1 MiB by default) as the maximum file size unless configured otherwise, while Multer does not limit file size. Larger files are rejected with 413. You can raise the limit per route, per module with \`MultipartModule.register()\`, or for the application with \`new FastifyAdapter({ multipart: { limits: { fileSize: 10 * 1024 * 1024 } } })\`.
- NestJS 12 supports \`@fastify/multipart\` v10 and \`@fastify/static\` v10. In \`@fastify/multipart\` v10, \`request.saveRequestFiles()\` no longer resolves to an array; read the files from the \`files\` property.
- Fastify adds \`FileStreamInterceptor()\`, which gives the handler a file stream instead of a buffer, so a large upload can be piped to its destination without being stored first.
- \`@fastify/multipart\` is an optional peer dependency. By default the adapter registers it when an upload interceptor is used.

### Cookies

Since NestJS 12.1, Nest supports cookies on every adapter without extra packages: \`@Cookies()\` and \`@SignedCookies()\` read cookies, and the adapter's \`setCookie()\` and \`clearCookie()\` write them. Applications that already use \`cookie-parser\` (Express) or \`@fastify/cookie\` keep working.

### Sessions

On Express, the docs use \`express-session\`. On Fastify, they use the \`@fastify/secure-session\` plugin, registered with \`app.register()\`. The session API is different (\`request.session.get()\` and \`set()\`), so session code is platform-specific.

### Security headers (Helmet)

Since NestJS 12.1, \`app.useSecurityHeaders()\` sets security headers with the same defaults as Helmet 8 and works the same way on Express, Fastify and the Node adapter, with no extra package. Before that, the Express recipe used \`helmet\` as middleware and the Fastify recipe used \`@fastify/helmet\` as a plugin. On Fastify the headers are written by an \`onRequest\` hook registered at the point where you call the method, so call it right after \`NestFactory.create()\`.

### CORS

\`app.enableCors()\` works on both, using the \`cors\` package on Express and \`@fastify/cors\` on Fastify. **The defaults differ.** The NestJS docs say the Express \`cors\` package answers preflight requests with \`GET,HEAD,PUT,PATCH,POST,DELETE\`, while \`@fastify/cors\` answers only the CORS-safelisted methods, \`GET,HEAD,POST\`. On Fastify, a cross-origin \`PUT\`, \`PATCH\` or \`DELETE\` is rejected at the preflight stage unless you list the methods yourself.

The lab confirmed it with \`app.enableCors({ origin: 'https://app.example.com' })\`. A preflight \`OPTIONS\` asking for \`PUT\` got \`Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE\` on Express and \`GET,HEAD,POST\` on Fastify. The fix is to set \`methods\` explicitly:

\`\`\`typescript
app.enableCors({
  origin: 'https://app.example.com',
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
});
\`\`\`

This is a silent break: the server starts normally, and only browser clients doing cross-origin writes fail.

### CSRF

Since NestJS 12.1, \`app.enableCsrfProtection()\` provides built-in CSRF protection on every adapter. The older recipes used \`csrf-csrf\` on Express and \`@fastify/csrf-protection\` on Fastify.

### Compression

On Express, use the \`compression\` middleware. On Fastify, register the \`@fastify/compress\` plugin with \`await app.register(compression)\`. By default it picks the first encoding the client accepts in this order: \`zstd\` (when Node supports it), \`br\`, \`gzip\`, \`deflate\`. Compression costs CPU, so for small JSON responses it can reduce throughput; measure it.

### Raw body for webhooks

Webhook providers such as payment services sign the exact bytes of the request body. If you verify the signature against a re-serialized JSON object, differences in spacing or key order break the check. Nest can keep the raw bytes when you create the app with \`{ rawBody: true }\`, and \`RawBodyRequest<T>\` types the request with a \`rawBody\` buffer. This works on both adapters. On Fastify the parser argument of \`useBodyParser()\` is a content type such as \`'application/json'\`, while on Express it is a parser name such as \`'json'\`.

The lab created both apps with \`rawBody: true\` and posted a JSON body with unusual spacing, signed with HMAC-SHA256. Both adapters exposed the exact original bytes in \`req.rawBody\`, and the signature verified on both.

### Body size limits

The defaults differ:

| Adapter | Default JSON body limit | Response when exceeded |
| --- | --- | --- |
| Express (and the Node adapter) | \`100kb\` | 413 \`request entity too large\` |
| Fastify | 1 MiB (1,048,576 bytes) | 413 \`Request body is too large\` |

The lab posted JSON bodies of about 90 KB, 200 KB, 900 KB and 1.2 MB. Express accepted 90 KB and rejected the rest with 413. Fastify accepted 90 KB, 200 KB and 900 KB and rejected 1.2 MB with 413. So switching to Fastify silently raises the limit about ten times, and switching back lowers it. To change it, use \`app.useBodyParser('json', { limit: '10mb' })\` on Express, or \`app.useBodyParser('application/json', { bodyLimit: 10_485_760 })\` on Fastify, or the \`bodyLimit\` option of \`FastifyAdapter\`.

Body size is also an event loop concern: \`JSON.parse\` runs synchronously on the main thread, so a very large body blocks every other request while it is parsed. Q3 (the Node.js event loop) covers this and the Express default of 100 kb. Keep limits as small as your API allows on either platform.

### Static assets and views

\`useStaticAssets()\` and \`setViewEngine()\` exist on both, but on Fastify they need \`@fastify/static\` and \`@fastify/view\`, and they take those plugins' options. With \`@nestjs/serve-static\` on Fastify, the docs say to set \`serveStaticOptions.fallthrough\` to \`true\` to get the Express behavior of sending \`index.html\` for unknown paths in a single-page application.

### GraphQL

The \`@nestjs/mercurius\` driver requires the Fastify adapter. \`@nestjs/apollo\` works on Express and on the Node adapter.

---

## 5. How Fastify works, and where its speed comes from

To explain *why* Fastify is faster, it helps to know its main design ideas.

### Plugins and encapsulation

In Fastify, almost everything is a plugin. A plugin is a function registered with \`fastify.register()\`. Each registered plugin gets its own **encapsulation context**: decorators, hooks and plugins registered inside it are visible to that context and its children, but not to its parent or siblings. This lets you, for example, apply authentication only to the routes registered inside one plugin. Nest does not map its modules onto Fastify encapsulation contexts; Nest modules are a dependency injection concept (Q4). In a Nest app you mostly meet plugins when you register Fastify plugins with \`app.register()\` in \`main.ts\`.

### Hooks

Fastify has a lifecycle of hooks instead of a middleware chain: \`onRequest\`, \`preParsing\`, \`preValidation\`, \`preHandler\`, \`preSerialization\`, \`onError\`, \`onSend\`, \`onResponse\`, and others. Hooks receive the Fastify \`Request\` and \`Reply\`, unlike middleware, which receives the raw Node objects. Nest uses hooks internally. For example, the Fastify adapter registers one \`onRequest\` hook that runs, in order, the steps that must happen before Nest middleware: the shutdown 503, CORS, security headers and others. The source comments that one hook costs less than six on every request.

### Routing with find-my-way

Fastify routes requests with **find-my-way**, a router based on a radix tree (a compact prefix tree). The router walks the path segment by segment instead of testing the request against each route's regular expression in order. Express 5 uses the \`router\` package and \`path-to-regexp\` 8, and matches routes in registration order. A tree lookup scales better with many routes, and because matching is by path structure, a static segment wins over a parameter regardless of declaration order (chapter 3).

### Schema-based validation and serialization

Fastify can attach a JSON Schema to each route. It compiles the schema into functions:

- **Validation** of \`body\`, \`querystring\`, \`params\` and \`headers\` uses **Ajv**.
- **Serialization** of the response uses **fast-json-stringify** when the route declares a \`response\` schema. The Fastify docs say that an output schema "can drastically increase throughput and help prevent accidental disclosure of sensitive information". Because the serializer only writes the properties listed in the schema, fields that are not in the schema are removed from the output.

In Nest, you attach a Fastify schema with the \`@RouteSchema()\` decorator from \`@nestjs/platform-fastify\`. Nest's own validation, with \`ValidationPipe\` and class-validator or Standard Schema libraries, works the same on both adapters (Q20). So in a typical Nest app you get Fastify's faster serialization only if you add response schemas, and you give up some platform independence by doing so.

The lab added \`@RouteSchema()\` with a response schema to one route that returns 20 users, each with 7 fields, and compared it with the same route without a schema. The schema route returned only the 4 fields listed in the schema, dropping \`passwordHash\`, \`roles\` and \`createdAt\`. Throughput was about 34,000 to 35,000 requests per second without the schema and about 36,000 to 38,000 with it over two rounds on this machine: a small gain, and also a demonstration of the filtering behavior. The gain depends on the size and shape of the payload.

One caution from the Fastify docs: schemas are compiled with \`new Function()\`, so schema definitions must be application code, never user input.

### Lower overhead per request

Fastify wraps Node's request and response in lightweight objects and avoids some work Express does on every request, such as building the middleware stack traversal. It also reuses objects and keeps request logging cheap. These savings are small per request, but they add up at high request rates on routes that do little else.

### Logging with pino

Fastify uses **pino** as its logger, and logging is disabled by default. Enable it with \`new FastifyAdapter({ logger: true })\`. Pino writes one JSON object per line and is designed for low overhead. Each request gets a request id, available as \`request.id\`, and a child logger as \`request.log\`.

Nest has its own built-in logger, which works on every adapter and, since recent versions, supports JSON output. The NestJS docs recommend a dedicated library such as Pino or Winston only when you need something the built-in logger leaves out, such as in-process transports, custom serializers, or the lowest overhead on very log-heavy services. A common approach is \`nestjs-pino\`, a community integration that uses pino as the Nest logger on both adapters. Whatever you choose, keep it the same across adapters so that a migration does not also change your log format.

---

## 6. Performance: what the benchmarks measure, and when the difference matters

### Published numbers

Three sources publish numbers, and they measure different things.

**Fastify's own benchmark page** compares plain frameworks on \`GET /\` returning \`{ hello: 'world' }\` and on a \`POST /\` with a JSON body. As of January 2027 it shows Fastify 5.12.10 at about 93,000 requests per second on GET, "1.4× faster than Express" (Express 5.3.0 at about 67,000), and about 73,600 against 44,400 on POST, "1.7× faster than Express". The page itself says: "These figures are illustrative. Real-world results depend on your hardware, Node.js version, and workload."

**The NestJS documentation** publishes benchmarks of Nest on each adapter, run with \`wrk\` and 100 connections on Node.js 24. On \`GET /\`, it reports Nest on Express at about 37,000 requests per second, Nest on Fastify at about 52,600, plain Fastify at about 57,100 and Nest on the Node adapter at about 55,600. On an M1 Pro, Nest on Fastify was about 40% ahead of Nest on Express on \`GET /users/:id\` and about 43% ahead on \`POST /echo\`. The docs add the key caveat: "These routes do almost no work. A route that queries a database or calls other services spends most of its time waiting for them, so for most applications these differences won't decide the choice."

**TechEmpower Framework Benchmarks** compare web frameworks across languages with several test types, including JSON serialization, single and multiple database queries, and fortunes rendered as HTML. They are useful to see how a framework behaves when a database is involved, but they are not a measurement of your application, and results change between rounds and hardware.

So the "2x to 3x" figure sometimes quoted for Fastify is higher than what current official pages show for Fastify 5 against Express 5, which is closer to 1.4x to 1.7x for plain frameworks, and similar for Nest on the two adapters. Treat any multiplier as specific to a version, a machine and a workload.

### Measured on this machine

The lab built one NestJS 12.8.0 application and ran it twice, once on each adapter, compiled with \`tsc\` and started with \`NODE_ENV=production\`. It had:

- \`GET /json\`, returning a small JSON object;
- \`POST /users\`, with a JSON body validated by a global \`ValidationPipe\` (whitelist and transform);
- \`GET /slow?ms=N\`, which waits N milliseconds with \`setTimeout\` to simulate a database or downstream call, then returns JSON.

Two Nest middlewares were applied to all routes. Each server was benchmarked with **autocannon**, 100 connections, a 3 second warm-up and a 10 second run, for 3 rounds, one server at a time. The table shows the median of the 3 rounds. Numbers are **measured on this machine** (8 vCPUs, Node.js 24.24.0), while it was otherwise quiet. The server was pinned with \`taskset\` to cores 0–3 and autocannon to cores 4–7, so the load generator did not share cores with the server.

The client and the server still ran on the same machine, so these numbers are indicative.

| Route | Express req/s | Fastify req/s | Fastify / Express | Express p50 / p99 (ms) | Fastify p50 / p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| \`GET /json\` | 22,149 | 33,921 | 1.53x | 4 / 7 | 2 / 4 |
| \`POST /users\` (DTO validation) | 12,714 | 17,788 | 1.40x | 7 / 13 | 5 / 7 |
| \`GET /slow\` (5 ms wait) | 14,984 | 15,973 | 1.07x | 6 / 9 | 6 / 8 |
| \`GET /slow\` (20 ms wait) | 4,781 | 4,809 | 1.01x | 20 / 23 | 20 / 22 |

No run had non-2xx responses, errors or timeouts. Across rounds, \`GET /json\` on Fastify ranged from about 33,700 to 35,400 requests per second, and on Express from about 21,900 to 22,200, so the run-to-run variation was much smaller than the gap.

How to read it:

- On the plain JSON route, Fastify handled about 53% more requests per second, close to the ratios published by NestJS and Fastify.
- With DTO validation, the gap narrowed to about 40%, because validation and transformation add the same CPU work on both adapters.
- With a 5 ms wait, the gap was about 7%. With a 20 ms wait, it disappeared: Express served 4,781 and Fastify 4,809 requests per second (a difference under 1%), and p50 was 20 ms on both.
- The reason is arithmetic. With 100 connections, a route that waits 20 ms can serve at most about 100 / 0.020 = 5,000 requests per second, whatever the framework. The framework overhead of a fraction of a millisecond is negligible next to the wait.

This is the same lesson as Q3: Node handles concurrent I/O well because waiting does not block the event loop, and the limit for an I/O-bound route is usually the downstream service, the database or the connection pool, not the HTTP framework. The adapter matters most for lightweight routes at high request rates, or when CPU is the scarce resource and you want to serve the same traffic with fewer instances.

### How to measure honestly

- **Benchmark your own application**, not a hello-world route. Include your middleware, guards, validation, serialization and realistic payloads.
- **Use a fixed setup**: same machine, same Node version, same number of connections and duration, \`NODE_ENV=production\`, logging at production level.
- **Warm up** before measuring, and run several rounds. Report the median.
- **Look at latency percentiles**, p50, p99 and beyond, not only requests per second. Averages hide tail latency.
- **Run the load generator on a separate machine** when possible, so it does not compete with the server for CPU.
- **Run one benchmark at a time.** Parallel benchmarks on the same machine distort each other.
- **Compare realistic routes.** If your hot route waits 20 ms for the database, the adapter comparison on that route will be close to a tie, and optimizing the query or the pool will help more.
- **Measure in production too.** Compare latency and error rates per route before and after a change, with the same traffic.

---

## 7. Express 5 changes that matter

NestJS 12 uses Express 5. If you or your team know Express 4, some behavior changed, and some of it affects Nest middleware and \`@Res()\` code.

- **Rejected promises are forwarded to error handlers.** Middleware and handlers that return a rejected promise now pass the error to the error handling middleware, so \`async\` middleware no longer needs a manual \`.catch(next)\`. In Nest, errors from middleware are handled by global filters.
- **Path syntax changed** because Express 5 uses \`path-to-regexp\` 8. In plain Express, a wildcard must be named (\`/*splat\` instead of \`/*\`), optional segments use braces (\`/:file{.:ext}\` instead of \`/:file.:ext?\`), and regular expression characters in strings are not supported. Nest provides a compatibility layer for Express, so an unnamed \`*\` still works in Nest routes, and NestJS 12 converts legacy wildcard syntax. Prefer the named form in new code.
- **Wildcard parameters are arrays** in Express 5, and unmatched optional parameters are omitted from \`req.params\`.
- **\`req.query\` is a getter** and can no longer be reassigned, and the default query parser changed from "extended" to "simple".
- **\`req.body\` is \`undefined\`** when no body was parsed, instead of \`{}\`.
- **\`express.urlencoded()\` defaults \`extended\` to \`false\`.**
- **Removed signatures**: \`res.json(obj, status)\`, \`res.send(obj, status)\`, \`res.redirect(url, status)\` (now \`res.redirect(status, url)\`), \`res.send(status)\` (use \`res.sendStatus\`), \`req.param()\`, and \`app.del()\`.
- **Static files**: dotfiles are ignored by default, including hidden directories such as \`.well-known\`.
- **\`app.listen()\`** passes listen errors to the callback instead of throwing.

For Nest apps, the most relevant are the promise handling, the path syntax for middleware and wildcards, and the removed response signatures in code that uses \`@Res()\`.

---

## 8. Testing on each adapter

On Express, end-to-end tests usually use **supertest** against the underlying HTTP server:

\`\`\`typescript
const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
const app = moduleRef.createNestApplication();
await app.init();
await request(app.getHttpServer()).get('/json').expect(200);
\`\`\`

On Fastify, the usual approach is **\`app.inject()\`**, which uses \`light-my-request\` to send a fake request without opening a socket. It only needs \`app.init()\`:

\`\`\`typescript
const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
await app.init();
await app.getHttpAdapter().getInstance().ready();

const res = await app.inject({ method: 'GET', url: '/json' });
expect(res.statusCode).toBe(200);
\`\`\`

Supertest can also work against Fastify if you call \`await app.getHttpAdapter().getInstance().ready()\` first, because Fastify finishes registering plugins asynchronously. The lab ran the same checks both ways: supertest on Express returned 200 for \`GET /json\` and 400 for an invalid \`POST /users\`, and \`inject()\` on Fastify returned the same status codes and bodies. Supertest against Fastify after \`ready()\` also returned 200.

Two traps:

- If your end-to-end tests call \`createNestApplication()\` without the adapter, they run on Express, not on the adapter your application uses. Pass the same adapter in tests.
- Tests that assert on platform-specific details, such as the exact 404 message format, headers like \`X-Powered-By\`, or \`ETag\`, can fail after switching.

---

## 9. Migration risks and a checklist

Moving an existing Nest app from Express to Fastify is mostly a change in \`main.ts\`, but the risks are in the code that touches the platform. The failures found in the lab fall into two groups.

**Loud failures** (a 500 and a \`TypeError\` in the logs):

- Middleware that calls \`res.status()\`, \`res.json()\` or \`res.send()\`.
- Handlers with \`@Res()\` that call Express methods such as \`res.status().json()\`, or Node methods such as \`res.setHeader()\` directly on the reply.

**Silent failures** (no error, different behavior):

- Middleware applied with \`forRoutes('cats')\` no longer runs for subpaths.
- CORS preflight rejects cross-origin \`PUT\`, \`PATCH\` and \`DELETE\` unless \`methods\` is set.
- The JSON body limit rises from 100 kb to 1 MiB.
- Upload size limits change, because \`@fastify/multipart\` defaults to the 1 MiB body limit.
- The server listens only on \`localhost\` if \`listen()\` has no host.
- Route order changes can make routes reachable that were shadowed on Express, or the reverse.
- Keep-alive timeout changes from 5 to 72 seconds.

A migration checklist:

1. **Inventory platform-specific code.** Search for \`@Res(\`, \`@Response(\`, \`from 'express'\`, \`app.use(\`, \`MiddlewareConsumer\`, \`FileInterceptor\`, \`cookie-parser\`, \`express-session\`, \`helmet\`, \`compression\`, \`multer\`, and direct access to \`req.\` or \`res.\` properties.
2. **Replace Express packages** with Fastify plugins or Nest's adapter-independent APIs: \`@fastify/helmet\` or \`useSecurityHeaders()\`, \`@fastify/compress\`, \`@fastify/cookie\` or \`@Cookies()\`, \`@fastify/secure-session\`, and the upload interceptors from \`@nestjs/platform-fastify/multipart\`.
3. **Fix middleware**: throw exceptions instead of writing responses, and make path patterns match subpaths explicitly with \`{/*splat}\` where needed.
4. **Fix \`@Res()\` handlers**: use \`FastifyReply\` methods, use \`reply.raw\` for Node stream APIs, or remove \`@Res()\` in favor of return values, \`StreamableFile\` or \`@Sse()\`.
5. **Check defaults**: body limit, upload limits, CORS \`methods\`, listen host, keep-alive timeout, query parser.
6. **Update tests**: pass \`FastifyAdapter\` to \`createNestApplication()\`, use \`inject()\`, and add tests for middleware coverage, CORS preflight, uploads and webhooks with raw body.
7. **Deploy the switch on its own**, with monitoring of latency and error rate per route, so that any change can be attributed to the adapter. Roll back if error rates rise.

Also check third-party Nest packages. Some assume Express, for example packages that register Express middleware or read Express request properties.

---

## 10. When to choose each

**Stay on Express when:**

- The application relies on Express middleware or packages that have no Fastify equivalent, or on Express-specific APIs.
- The team knows Express well, and there is no measured performance problem.
- You use sub-domain routing with \`@Controller({ host })\`.
- Throughput is limited by the database, external services or business logic, which is the common case.

**Switch to Fastify when:**

- You want Fastify's ecosystem: plugins, route constraints (\`@RouteConstraints()\`), route config (\`@RouteConfig()\`), schema-based serialization with \`@RouteSchema()\`, or Mercurius for GraphQL.
- Framework overhead is a measured bottleneck: lightweight routes at high request rates, or CPU-bound services where per-request overhead shows up in profiles.
- You are starting a new service and the team is comfortable with Fastify's model.

**Consider the Node adapter when:**

- You are on NestJS 12.3 or later and want lower overhead while keeping Express-style request and response objects and most Express middleware. Nest recommends it since 12.3 and plans to make it the default in v13.

**Decision criteria, in order:**

1. Is there a measured bottleneck in the HTTP layer? If not, the adapter is not the problem to solve.
2. Does the code depend on Express-specific APIs or middleware? If yes, estimate the migration cost.
3. Do you need Fastify-specific features? If yes, Fastify is the natural choice.
4. Would the Node adapter give the performance gain with less migration risk?

---

## 11. Bridge to your experience: NestJS in Memora and Book Finder

Your public GitHub account has NestJS backends. Everything below was checked in the code on the default branch.

**Memora (\`memora-chat\`, \`packages/backend\`, NestJS 11)**

- \`package.json\` depends on \`@nestjs/platform-express\`, and \`main.ts\` calls \`NestFactory.create(AppModule)\` without an adapter, so Memora runs on **Express**.
- \`main.ts\` calls \`app.enableCors({ origin })\` with the origins from \`FRONTEND_ORIGIN\`, but does not set \`methods\`. On Express this is fine, because the default allows \`PUT\`, \`PATCH\` and \`DELETE\`. If Memora moved to Fastify, cross-origin \`PUT\`, \`PATCH\` or \`DELETE\` requests from the frontend would fail at preflight unless \`methods\` were listed (chapter 4).
- \`ChatController.streamMessage\` uses \`@Res() res: Response\` with \`Response\` imported from \`express\`, and calls \`res.setHeader()\`, \`res.flushHeaders()\`, \`res.write()\`, \`res.on('close')\` and \`res.end()\` to stream server-sent events. The lab ran a simplified copy of this handler: it worked on Express and failed on Fastify with \`TypeError: res.setHeader is not a function\`. On Fastify it would need \`res.raw\`, or it could be rewritten with Nest's \`@Sse()\`. This is a concrete example of library-specific mode (chapter 3).
- The end-to-end tests import \`supertest\`, which fits the Express adapter (chapter 8).

**Book Finder (\`book-finder-backend\`, NestJS 10)**

- \`package.json\` depends on \`@nestjs/platform-express\`, and \`main.ts\` calls \`NestFactory.create(AppModule)\` without an adapter, so it also runs on **Express**.
- \`main.ts\` calls \`app.enableCors()\` with no options.
- \`HttpExceptionFilter\` imports \`Response\` from \`express\` and calls \`response.status(status).json(...)\`. \`switchToHttp().getResponse()\` returns the \`FastifyReply\` on Fastify, which has no \`json()\` method, so this filter would fail on Fastify.
- Several controllers import \`Request\` from \`express\` for \`@Req()\`.

**If you ever migrate, the filter is the first thing to change**

Book Finder's \`HttpExceptionFilter\` is registered globally, so it handles every \`HttpException\`. If you ever migrate, the filter is the first thing to change:

- **Book Finder exception filter.** The Nest docs show a platform-agnostic filter that injects \`HttpAdapterHost\` from \`@nestjs/core\` and sends the response with \`httpAdapter.reply(ctx.getResponse(), body, status)\`, instead of \`response.status().json()\`. Each adapter implements \`reply()\`, so the same filter works on Express and on Fastify.
- **Memora SSE stream.** Write to the underlying Node response with \`const raw = res.raw ?? res;\` (chapter 3). \`FastifyReply\` exposes that response as \`raw\`, and the Express \`Response\` is itself the Node response. Alternatively, rewrite the handler with \`@Sse()\`.

A portable version of Book Finder's filter:

\`\`\`typescript
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: HttpException, host: ArgumentsHost) {
    // Read the adapter here: it may not be available yet in the constructor.
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();
    const request = ctx.getRequest();
    const status = exception.getStatus() || HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse = exception.getResponse();
    const errorResponse =
      typeof exceptionResponse === 'object'
        ? exceptionResponse
        : { message: exceptionResponse };

    const body = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      ...errorResponse,
    };
    httpAdapter.reply(ctx.getResponse(), body, status);
  }
}
\`\`\`

Book Finder currently registers the filter with \`app.useGlobalFilters(new HttpExceptionFilter())\`. A filter created with \`new\` does not get constructor injection, so register the portable version with \`{ provide: APP_FILTER, useClass: HttpExceptionFilter }\` in the providers of \`AppModule\`, where \`APP_FILTER\` comes from \`@nestjs/core\`. Alternatively, keep \`app.useGlobalFilters()\` and pass \`app.get(HttpAdapterHost)\` to the constructor.

**EDGE.** You use NestJS at EDGE. Nothing here claims which adapter EDGE uses. If asked, describe what you verified in your own projects, and say that you would check the adapter and the platform-specific code before recommending a switch.

---

## 12. How to answer Q12 in an interview

When the interviewer asks: *"When building APIs with NestJS, what are the differences between Express and Fastify underlying platforms, and when would you switch?"*, aim for a structured answer of about 90 seconds.

1. **Adapter.** Nest doesn't talk to HTTP directly; it uses an HTTP adapter. Express is the default (\`@nestjs/platform-express\`), and Fastify is enabled by passing \`new FastifyAdapter()\` from \`@nestjs/platform-fastify\`. Controllers, providers, guards, pipes, interceptors and filters are the same on both.
2. **Differences.** Express has the largest middleware ecosystem. Fastify is built for low overhead: a radix-tree router (find-my-way), optional schema-based serialization with fast-json-stringify, plugins with encapsulation, hooks instead of middleware, and pino for logging.
3. **Where it leaks.** On Fastify, middleware receives the raw Node request and response, without Express helpers, and runs before body parsing. \`@Res()\` gives a \`FastifyReply\`. Uploads use \`@fastify/multipart\` instead of Multer. Defaults differ: body limit 1 MiB vs 100 kb, CORS methods, listen host.
4. **Performance.** Fastify is faster on routes that do little work, roughly 1.4x to 1.7x in official benchmarks, but when a route waits for the database or another service, the difference shrinks or disappears.
5. **When to switch.** When the HTTP layer is a measured bottleneck, or when you need Fastify features, and after checking middleware and \`@Res()\` code. Mention that NestJS also has the Node adapter, recommended since v12.3 and planned as the default in v13.

### Example spoken answer

> "NestJS doesn't implement HTTP itself. It uses an HTTP adapter, and by default that adapter is Express, from platform-express. If I want Fastify, I install platform-fastify and pass a FastifyAdapter to NestFactory.create. Most of the application doesn't change: modules, controllers, guards, pipes, interceptors and filters work the same on both.
>
> The differences show up where the code touches the platform. Express has a huge ecosystem of middleware. Fastify uses plugins and hooks instead, and Nest runs Express-style middleware on Fastify through the middie plugin. That middleware receives the raw Node request and response, so Express helpers like res.status or res.json don't exist there, and the body isn't parsed yet. The same happens with @Res(): on Fastify it gives you a FastifyReply, so code that calls res.status().json() or res.setHeader() breaks. File uploads use Multer on Express and fastify multipart on Fastify. Some defaults also change, like the JSON body limit, which is 100 kb on Express and 1 MiB on Fastify, and the default CORS methods.
>
> On performance, Fastify has less overhead per request, thanks to its radix-tree router, find-my-way, and optional schema-based serialization. In the official benchmarks the difference is around 1.4 to 1.7 times on routes that do almost nothing. But if a route spends most of its time waiting for the database, the adapter barely matters. I measured this on a small Nest app: Fastify was about 1.5 times faster on a plain JSON route, but with a 20 millisecond wait both were the same.
>
> So I would switch only if profiling shows the HTTP layer is a bottleneck, or if I need Fastify features like plugins or schema serialization. Before switching, I would check middleware, @Res() handlers, uploads and CORS, run the end-to-end tests on the new adapter, and deploy the change on its own. Nest also has the Node adapter, recommended since v12.3 and planned as the default in v13, which keeps Express-style objects. Overall, framework overhead only matters when the handler is cheap. With a database in the path, the bottleneck is elsewhere, so I'd choose by ecosystem and only switch if a profile shows the framework on the hot path."

### Connecting to your experience

You can add: "In Memora, a NestJS backend I built, we use the default Express adapter. The streaming endpoint uses @Res() with the Express response and calls setHeader, write and end. I checked that this handler fails on Fastify, because @Res() there is a FastifyReply, so a migration would need reply.raw or a rewrite with Nest's SSE support." Only say what the code shows.

### Common interviewer traps

- Saying Nest is "built on Express". Nest is platform-agnostic; Express is only the default adapter.
- Quoting "2x to 3x" as a fixed fact. Current official benchmarks show smaller ratios, and they depend on the workload.
- Saying Fastify cannot use Express middleware. It can, through \`@fastify/middie\`, but with raw Node objects and some path-matching differences.
- Forgetting that middleware on Fastify gets the raw request and response, not \`FastifyRequest\` and \`FastifyReply\`.
- Assuming \`@Res()\` gives the same object on both platforms.
- Ignoring silent changes: CORS methods, body limits, middleware subpaths, listen host.
- Switching adapters to fix a slow endpoint that is actually waiting on the database.`,
  sources: [
    {
      "title": "NestJS Docs: HTTP adapters (Performance, Node adapter, Fastify adapter, Express adapter, middleware on Fastify)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/http/performance",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Platform agnosticism (HttpAdapterHost)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/faq/http-adapter",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Nest vs Fastify, Express and Hono (benchmarks)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/faq/nest-vs-fastify-express-hono",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Middleware (Fastify warning, subpath matching)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/middlewares",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Controllers (@Res() library-specific mode, route order, sub-domain routing)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/controllers",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Raw body (Express, Fastify, body size limit)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/faq/raw-body",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: File upload (Multer and @fastify/multipart)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/http/file-upload",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: CORS (different defaults on Express and Fastify)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/security/cors",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Helmet and useSecurityHeaders()",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/security/helmet",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Compression (@fastify/compress)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/http/compression",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Cookies",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/http/cookies",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Sessions (@fastify/secure-session)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/http/sessions",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: CSRF protection",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/security/csrf",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Logger (built-in logger, Pino and Winston)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/application/logger",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Migration guide (v12, Fastify plugins v10)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/migration",
      "type": "doc"
    },
    {
      "title": "NestJS source: FastifyAdapter",
      "author": "NestJS",
      "url": "https://github.com/nestjs/nest/blob/master/packages/platform-fastify/adapters/fastify-adapter.ts",
      "type": "doc"
    },
    {
      "title": "NestJS source: ExpressAdapter",
      "author": "NestJS",
      "url": "https://github.com/nestjs/nest/blob/master/packages/platform-express/adapters/express-adapter.ts",
      "type": "doc"
    },
    {
      "title": "Fastify Docs: Middleware (@fastify/middie, @fastify/express)",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Reference/Middleware/",
      "type": "doc"
    },
    {
      "title": "Fastify Docs: Encapsulation",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Reference/Encapsulation/",
      "type": "doc"
    },
    {
      "title": "Fastify Docs: Hooks",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Reference/Hooks/",
      "type": "doc"
    },
    {
      "title": "Fastify Docs: Validation and Serialization (Ajv, fast-json-stringify)",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/",
      "type": "doc"
    },
    {
      "title": "Fastify Docs: Logging (pino)",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Reference/Logging/",
      "type": "doc"
    },
    {
      "title": "Fastify Docs: Benchmarking guide (autocannon)",
      "author": "Fastify",
      "url": "https://fastify.dev/docs/latest/Guides/Benchmarking/",
      "type": "doc"
    },
    {
      "title": "Fastify Benchmarks",
      "author": "Fastify",
      "url": "https://fastify.dev/benchmarks/",
      "type": "doc"
    },
    {
      "title": "fastify/benchmarks suite",
      "author": "Fastify",
      "url": "https://github.com/fastify/benchmarks",
      "type": "doc"
    },
    {
      "title": "find-my-way: radix-tree HTTP router",
      "author": "Tomas Della Vedova and contributors",
      "url": "https://github.com/delvedor/find-my-way",
      "type": "doc"
    },
    {
      "title": "fast-json-stringify",
      "author": "Fastify",
      "url": "https://github.com/fastify/fast-json-stringify",
      "type": "doc"
    },
    {
      "title": "@fastify/middie",
      "author": "Fastify",
      "url": "https://github.com/fastify/middie",
      "type": "doc"
    },
    {
      "title": "Pino logger",
      "author": "Pino",
      "url": "https://github.com/pinojs/pino",
      "type": "doc"
    },
    {
      "title": "light-my-request (inject)",
      "author": "Fastify",
      "url": "https://github.com/fastify/light-my-request",
      "type": "doc"
    },
    {
      "title": "autocannon",
      "author": "Matteo Collina",
      "url": "https://github.com/mcollina/autocannon",
      "type": "doc"
    },
    {
      "title": "Express: Migrating to Express 5",
      "author": "Express",
      "url": "https://expressjs.com/en/guide/migrating-5.html",
      "type": "doc"
    },
    {
      "title": "Express release history",
      "author": "Express",
      "url": "https://github.com/expressjs/express/blob/master/History.md",
      "type": "doc"
    },
    {
      "title": "TechEmpower Framework Benchmarks",
      "author": "TechEmpower",
      "url": "https://www.techempower.com/benchmarks/",
      "type": "doc"
    },
    {
      "title": "NestJS Docs: Exception filters (platform-agnostic filter with HttpAdapterHost)",
      "author": "NestJS",
      "url": "https://docs.nestjs.com/exception-filters",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "A \"fast\" Introduction to Fastify - Matteo Collina, NearForm",
      "channel": "OpenJS Foundation",
      "url": "https://www.youtube.com/watch?v=MOvLdfUhqrU",
      "duration": "27:54"
    },
    {
      "title": "Fastify Technical Principles",
      "channel": "Adventures in Nodeland - Matteo Collina",
      "url": "https://www.youtube.com/watch?v=43X1VqlZTQ8",
      "duration": "14:41"
    },
    {
      "title": "1, 2, 3... Fastify! - Matteo Collina",
      "channel": "JavaScript Conferences by GitNation",
      "url": "https://www.youtube.com/watch?v=-X84Cq-nsLw",
      "duration": "35:36"
    }
  ],
  interviewQuestion: {
    question: "When building APIs with NestJS, what are the differences between Express and Fastify underlying platforms, and when would you switch?",
    tips: `- Contexto: por padrão, o NestJS usa o \`platform-express\`. O Express é o padrão da indústria no Node há mais de uma década, tem uma infinidade de middlewares compatíveis e uma comunidade gigantesca, mas foi construído com arquitetura mais antiga e é mais lento em throughput alto.
- O \`platform-fastify\`: focado em altíssima performance, com serialização de JSON extremamente rápida (via schemas) e menor overhead por requisição, chegando a dar 2x a 3x mais requisições por segundo.
- Quando trocar: se o throughput da API for gargalo real e você precisar economizar CPU/memória no Node.
- Cuidado sênior: você troca para Fastify ciente de que alguns middlewares legados feitos para \`(req, res, next)\` do Express não funcionam direto sem adapters, e detalhes de manipulação de headers/streams mudam levemente.

Note: the second tip overstates the gain. Fastify's own benchmark page currently shows Fastify 5.12.10 about 1.4x faster than Express 5.3.0 on GET and about 1.7x on POST, and the NestJS docs show Nest on Fastify about 40% ahead of Nest on Express on routes that do almost no work. Schema-based serialization only applies when a route declares a response schema (\`@RouteSchema()\` in Nest). The gain also shrinks when routes wait for a database or another service: in the lab for this course, Fastify was about 1.5x faster on a plain JSON route and equal with a 20 ms wait (chapter 6). The fourth tip is right, with a detail: Nest runs Express-style middleware on Fastify through \`@fastify/middie\`, but that middleware receives the raw Node request and response, so Express helpers such as \`res.status()\` and \`res.json()\` are missing (chapter 3). Also, since NestJS 12.3 the docs recommend the Node adapter for performance, and it is planned as the default in v13 (chapter 2).`,
  },
  followUps: [
    {
      "question": "What is an HTTP adapter in NestJS, and what stays the same when you change it?",
      "answerOutline": "- Nest does not talk to an HTTP server directly. The adapter proxies middleware and handlers to the underlying library.\n- Official adapters in NestJS 12: `ExpressAdapter` (default), `FastifyAdapter`, and `NodeAdapter` on `node:http` (recommended since v12.3, planned as the default in v13).\n- Modules, dependency injection, controllers, guards, pipes, interceptors, filters and the request lifecycle are the same.\n- What changes is code that touches platform objects: middleware, `@Res()`, `switchToHttp().getResponse()`, uploads and some defaults."
    },
    {
      "question": "How do you enable Fastify in a NestJS application?",
      "answerOutline": "- Install `@nestjs/platform-fastify`.\n- Pass `new FastifyAdapter()` as the second argument of `NestFactory.create()`, typed as `NestFastifyApplication`.\n- Pass `'0.0.0.0'` to `listen()` in containers, because Fastify listens on localhost by default.\n- Pass the same adapter in end-to-end tests."
    },
    {
      "question": "Why does Express middleware sometimes fail on Fastify?",
      "answerOutline": "- Fastify has no built-in middleware. Nest uses `@fastify/middie`, which runs middleware on the raw Node request and response before Fastify wraps them.\n- The raw response has no `res.status()` or `res.json()`, so calling them throws a `TypeError` and returns 500. Throw an exception instead.\n- Middleware runs before body parsing, and the raw request has no route parameters, so `req.body` and `req.params` are undefined. Put such checks in a guard.\n- Path matching differs: `forRoutes('cats')` matches subpaths on Express but only `/cats` on Fastify."
    },
    {
      "question": "What changes with @Res() on Fastify?",
      "answerOutline": "- `@Res()` puts the handler in library-specific mode: the handler must send the response itself.\n- On Express it is the Express `Response`; on Fastify it is the `FastifyReply`.\n- `res.status().json()` and `res.setHeader()` fail on `FastifyReply`. Use `reply.code().send()`, `reply.header()`, or `reply.raw` for Node stream APIs.\n- Prefer returning values, `StreamableFile` or `@Sse()` to stay platform-independent."
    },
    {
      "question": "Where does Fastify's speed come from?",
      "answerOutline": "- find-my-way, a radix-tree router.\n- Schema-based serialization with fast-json-stringify when a response schema is declared, which also strips unlisted fields.\n- Lower overhead per request: lightweight request and reply wrappers, hooks instead of a middleware chain.\n- In Nest, part of the gain is absorbed by Nest's own layers, and schema serialization requires `@RouteSchema()`."
    },
    {
      "question": "Does switching to Fastify make a typical API much faster?",
      "answerOutline": "- Only if the HTTP layer is a significant part of the request time.\n- If the route waits for a database or another service, the wait dominates. In the lab, Fastify was about 1.5x faster on a plain JSON route, about 1.07x with a 5 ms wait, and equal with a 20 ms wait.\n- Measure your own routes before deciding."
    },
    {
      "question": "How would you benchmark Express vs Fastify fairly?",
      "answerOutline": "- Use the real application with production settings, realistic payloads and middleware.\n- Use autocannon or wrk with fixed connections and duration, warm up, run several rounds, and report the median.\n- Report p50 and p99 latency, not only requests per second.\n- Run one benchmark at a time, ideally with the load generator on another machine."
    },
    {
      "question": "How do file uploads differ?",
      "answerOutline": "- Express uses Multer through `@nestjs/platform-express`. Fastify uses the same interceptors from `@nestjs/platform-fastify/multipart`, backed by `@fastify/multipart`.\n- `UploadedMultipartFile` has the same shape as `Express.Multer.File`.\n- `@fastify/multipart` limits file size to the body limit (1 MiB by default), while Multer has no default file size limit.\n- Fastify adds `FileStreamInterceptor()` for streaming uploads."
    },
    {
      "question": "How do you verify a webhook signature on each adapter?",
      "answerOutline": "- Create the app with `{ rawBody: true }` and read `req.rawBody`, typed with `RawBodyRequest<T>`. This works on both adapters.\n- Verify the signature against the raw bytes, not against a re-serialized JSON object.\n- Verification belongs in a guard or the handler, not in middleware on Fastify, where the body is not parsed yet."
    },
    {
      "question": "What defaults change when moving from Express to Fastify?",
      "answerOutline": "- JSON body limit: 100 kb on Express, 1 MiB on Fastify.\n- CORS: default allowed methods are `GET,HEAD,PUT,PATCH,POST,DELETE` on Express and `GET,HEAD,POST` on Fastify.\n- Listen host: all interfaces on Express, localhost on Fastify.\n- Keep-alive timeout: 5 seconds on Express, 72 seconds on Fastify.\n- Route matching: registration order on Express, specificity on Fastify; case-insensitive on Express, case-sensitive on Fastify."
    },
    {
      "question": "How do you test a Nest application on Fastify?",
      "answerOutline": "- Use `app.inject()` from `NestFastifyApplication`, which uses light-my-request and needs no listening socket.\n- Call `ready()` after `init()` before using supertest against Fastify.\n- Pass `new FastifyAdapter()` to `createNestApplication()`, otherwise tests run on Express."
    },
    {
      "question": "What changed in Express 5 that matters for Nest?",
      "answerOutline": "- Rejected promises from async middleware and handlers are forwarded to error handlers.\n- Path syntax changed with path-to-regexp 8: named wildcards, braces for optional segments. Nest keeps compatibility with unnamed `*`.\n- `req.query` is a getter, `req.body` is undefined when not parsed, and `urlencoded` defaults `extended` to false.\n- Old signatures such as `res.json(obj, status)` and `res.redirect(url, status)` were removed."
    },
    {
      "question": "What is the Node adapter, and how does it affect this decision?",
      "answerOutline": "- `@nestjs/platform-node` runs Nest directly on `node:http`.\n- Since NestJS 12.3 the docs recommend it: in their benchmarks it was about 50% faster than Nest on Express and about 5% faster than Nest on Fastify.\n- It keeps Express-style request and response helpers, so most Express middleware works.\n- It is planned to become the default in NestJS 13. Express remains the default until then."
    },
    {
      "question": "How does logging differ?",
      "answerOutline": "- Fastify uses pino, disabled by default, enabled with `new FastifyAdapter({ logger: true })`, with a request id per request.\n- Nest's built-in logger works on every adapter and supports JSON output.\n- Use pino through an integration such as nestjs-pino if you need its overhead or serializers, and keep the logging setup the same across adapters."
    },
    {
      "question": "What would you check before migrating an existing Express-based Nest app to Fastify?",
      "answerOutline": "- Inventory `@Res()`, Express imports, middleware, uploads, cookies, sessions, helmet and compression.\n- Replace Express packages with Fastify plugins or Nest's adapter-independent APIs.\n- Fix middleware and `@Res()` handlers, and check defaults (body limits, CORS methods, listen host).\n- Run end-to-end tests on Fastify, then deploy the switch alone while monitoring latency and errors per route."
    }
  ],
  exercise: `## Exercise: Run the same Nest app on Express and Fastify, and measure the difference

### Part 1: One app, two adapters
1. Create a NestJS 12 app with \`GET /json\`, \`POST /users\` validated by a global \`ValidationPipe\`, and \`GET /slow?ms=20\` that waits with \`setTimeout\`.
2. Add \`server.ts\` that starts the app on Express by default and on Fastify when passed \`fastify\`. Compile with \`tsc\` so decorator metadata is emitted.
3. Confirm that valid and invalid \`POST /users\` return the same status and body on both.

### Part 2: Find the leaks
1. Add a middleware that rejects requests with \`res.status(403).json(...)\`. Call it on both adapters and record the status codes and the error in the Fastify logs.
2. Rewrite it to throw \`ForbiddenException\`, and confirm it returns 403 on both.
3. Add handlers with \`@Res()\` that use \`res.status().json()\`, \`res.setHeader()\` and \`reply.code().send()\`. Record which ones work on each adapter.
4. Apply a middleware with \`forRoutes('cats')\` and check whether it runs for \`/cats/5\` on each adapter.
5. Call \`enableCors()\` and send a preflight \`OPTIONS\` with \`Access-Control-Request-Method: PUT\`. Compare \`Access-Control-Allow-Methods\`.
6. Post JSON bodies of 90 KB, 200 KB, 900 KB and 1.2 MB, and record where each adapter returns 413.

### Part 3: Benchmark
1. Run autocannon with 100 connections for 10 seconds, after a 3 second warm-up, against \`GET /json\`, \`POST /users\`, \`GET /slow?ms=5\` and \`GET /slow?ms=20\`.
2. Run one server at a time, for 3 rounds, and take the median.
3. Record requests per second and p50/p99 latency, and explain why the gap shrinks as the wait grows.

### What "done" looks like
- The same application runs on both adapters, and validation behaves identically.
- You can show one loud failure (middleware or \`@Res()\`) and one silent failure (CORS, subpaths or body limit) on Fastify, and fix the loud one.
- You have a table of throughput and latency for both adapters, and you can explain when the adapter matters.
- You can give the 90-second answer to Q12 and connect it to the Express-specific code in your own NestJS projects.`,
  checklist: [
    {
      "id": "c1",
      "label": "Explain that Nest uses an HTTP adapter, that Express is the default, and what stays the same on Fastify"
    },
    {
      "id": "c2",
      "label": "Describe where the platform leaks: raw req/res in Fastify middleware, `@Res()` as `FastifyReply`, middie and path matching"
    },
    {
      "id": "c3",
      "label": "Name the Fastify equivalents for uploads, security headers, CORS, compression and sessions, and the defaults that change (body limit, CORS methods, listen host)"
    },
    {
      "id": "c4",
      "label": "Explain where Fastify's speed comes from and why it matters less when routes wait for I/O"
    },
    {
      "id": "c5",
      "label": "Benchmark honestly with autocannon, fixed connections and duration, several rounds, and p50/p99, and list the migration risks and test the app on the target adapter"
    },
    {
      "id": "c6",
      "label": "Give the 90-second answer to Q12, including the Node adapter as context (recommended since v12.3, planned as the default in v13)"
    }
  ],
  sourceQuestion: 12,
};
