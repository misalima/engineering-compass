import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-di-scopes-lifecycle",
  moduleId: "node-nestjs",
  title: "Dependency injection, provider scopes and lifecycle hooks",
  summary: "Default singleton providers, when request scope hurts, and shutdown hooks that close DB/queues.",
  status: "researched",
  reading: `## 1. Inversion of control and dependency injection

NestJS is, before anything else, a dependency injection framework for Node.js. Controllers, guards, pipes and modules are built on top of one mechanism: a container that creates your classes and passes each one the objects it needs. Understanding that mechanism explains provider scopes, lifecycle hooks and most of the startup errors you will ever see, so this course starts there.

### The problem DI solves

Without a container, a class that needs another object creates it itself:

\`\`\`ts
class OrdersService {
  private readonly db = new PrismaClient();
  private readonly mailer = new SmtpMailer(process.env.SMTP_URL!);
}
\`\`\`

This works, but it has three costs that grow with the codebase:

- **The class decides which implementation it uses.** Switching to a fake mailer in a test, or to another database client, means editing \`OrdersService\`.
- **Lifetimes are hidden.** Every \`new OrdersService()\` creates another \`PrismaClient\`, and each client opens its own connection pool.
- **Construction order becomes your job.** If \`SmtpMailer\` needs a config object that needs environment loading, every caller has to know how to build the whole chain.

**Inversion of control (IoC)** means the class no longer controls how its dependencies are created. **Dependency injection (DI)** is the most common way to do that: the dependencies are passed in from the outside, usually through the constructor, and a container (the IoC container) builds the graph. Martin Fowler's article *Inversion of Control Containers and the Dependency Injection pattern* is the classic explanation of the distinction: IoC is the general principle, and DI is one technique for achieving it.

\`\`\`ts
@Injectable()
class OrdersService {
  constructor(
    private readonly db: PrismaService,
    private readonly mailer: Mailer,
  ) {}
}
\`\`\`

Now \`OrdersService\` declares *what* it needs. *Who* creates those objects, *when*, and *how many* instances exist is decided by the container and by the module configuration.

### Why DI helps in practice

- **Testing.** A unit test can pass fakes directly: \`new OrdersService(fakeDb, fakeMailer)\`. An integration test can boot the real module and replace one provider with a mock through the testing module (chapter 11).
- **Swapping implementations.** A token can point to a real implementation in production and to a stub in development, without changing the consumers (chapter 3).
- **Controlled lifetimes.** The container decides whether an object is shared by the whole application, created per request, or created per consumer (chapter 5).
- **Explicit architecture.** Constructor parameters are a list of what a class depends on. A class with ten dependencies is visibly doing too much.

### DI and hexagonal architecture

In hexagonal architecture (ports and adapters), the application core depends on **ports**, which are interfaces it defines, and **adapters** implement those ports for a specific technology. DI is what connects the two at runtime: the core asks for a port, and the container supplies the adapter that was registered for it. Nest's custom providers are the wiring. The topics *Hexagonal architecture: ports and adapters* and *Testing hexagonal applications* cover the design side; this course covers the Nest mechanics that make it possible, especially tokens for interfaces (chapter 3).

### What Nest adds on top of plain DI

A plain DI container maps tokens to instances. Nest adds:

- **Modules**, which group providers and control which providers are visible where (chapter 4).
- **Decorator metadata**, which lets the constructor's TypeScript types act as injection tokens (chapter 2).
- **Scopes**, which control lifetimes (chapter 5).
- **Lifecycle hooks**, which let providers run code at startup and shutdown (chapter 8).
- **Integration with the HTTP layer**, so controllers, guards, interceptors and pipes are also created by the container.

---

## 2. How Nest resolves providers

### Providers, tokens and registration

A **provider** is anything the container can inject: a service, a repository, a factory, a configuration object. The simplest provider is a class marked with \`@Injectable()\`:

\`\`\`ts
import { Injectable } from '@nestjs/common';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}
}
\`\`\`

\`@Injectable()\` attaches metadata to the class that marks it as manageable by the container. It is not strictly required for a class with no dependencies, but it is required when the class has its own dependencies that Nest must resolve, and it is the convention for every provider.

Every provider is registered under a **token**. For a class provider, the token is the class itself. Writing \`providers: [UsersService]\` in a module is shorthand for:

\`\`\`ts
providers: [{ provide: UsersService, useClass: UsersService }]
\`\`\`

The registration associates the token \`UsersService\` with the class \`UsersService\`. Custom providers can use other tokens and other ways of producing the value (chapter 3).

### Where the constructor types come from: \`emitDecoratorMetadata\`

TypeScript types disappear at compile time, so how can Nest know that the first constructor parameter is \`PrismaService\`? The answer is a compiler option. With \`emitDecoratorMetadata\` enabled (together with \`experimentalDecorators\`, the legacy decorator mode Nest uses), TypeScript emits runtime type metadata for decorated classes. The TypeScript documentation says that when it is enabled, "as long as the \`reflect-metadata\` library has been imported, additional design-time type information will be exposed at runtime."

The emitted metadata includes \`design:paramtypes\`, an array with the constructor parameter types. Nest reads it with \`Reflect.getMetadata('design:paramtypes', UsersService)\`. In the Nest source, the constant \`PARAMTYPES_METADATA\` is literally the string \`'design:paramtypes'\`, and \`@nestjs/core\` imports \`reflect-metadata\` itself.

A small lab app shows what is emitted. With \`emitDecoratorMetadata\` on:

\`\`\`text
design:paramtypes of Notifier: [ [class Mailer] ]
started; Notifier.mailer = Mailer {}
\`\`\`

With the option off, compiled with \`tsc\` and otherwise identical code:

\`\`\`text
design:paramtypes of Notifier: undefined
WARN [InjectorLogger] The Notifier has no decorator metadata, so nothing says what to inject as the argument at index [0], and it will be undefined.
...
started; Notifier.mailer = undefined
\`\`\`

This is a trap worth knowing: without the metadata, the application **starts**, logs a warning, and injects \`undefined\`. The failure shows up later, as a \`TypeError\` when the method calls \`this.mailer.send()\`. The Nest warning itself names the usual causes: running with a compiler that does not emit decorator metadata, such as \`tsx\` or \`esbuild\` without the right plugin, or a \`tsconfig.json\` without the option. The Nest CLI enables it by default.

### Interfaces cannot be tokens

Interfaces and type aliases are erased completely during compilation. If a constructor parameter is typed as an interface, TypeScript emits \`Object\` for it, because there is no runtime value to record:

\`\`\`ts
interface Mailer { send(): void }

@Injectable()
class Notifier {
  constructor(public readonly mailer: Mailer) {}
}
\`\`\`

\`\`\`text
design:paramtypes of Notifier: [ 'Object' ]
interface dependency error: Error | Nest can't resolve dependencies of the Notifier (?). Please make sure that the argument at index [0] is available in the current module.
\`\`\`

The same happens with \`import type { MailerService } from './mailer.service'\`: a type-only import is erased, so the parameter type becomes \`Object\` or \`undefined\`. The error message for this case says "The dependency at index [0] appears to be undefined at runtime" and suggests changing \`import type\` to a normal import. The fix for interfaces is a custom token or an abstract class (chapter 3).

### The resolution algorithm

When Nest instantiates a class, it does roughly this, for each constructor parameter:

1. **Find the token.** Start from \`design:paramtypes\`. If the parameter has \`@Inject(token)\`, that token replaces the type at that index (Nest stores these overrides as \`self:paramtypes\` metadata).
2. **Look up the token in the module.** Nest looks in the providers of the module that hosts the class. If it is not there, it looks in the providers exported by the modules that this module imports, and in global modules.
3. **Create or reuse the instance.** For the default scope, Nest creates the instance the first time it is needed and caches it. Later lookups return the cached instance.
4. **Recurse.** If the dependency has its own dependencies, they are resolved first. The docs describe dependency analysis as transitive and resolved "bottom up".

Two consequences follow:

- **Registration is per module.** A provider registered in two modules is two separate registrations, and each module gets its own instance (chapter 4).
- **Visibility is explicit.** A provider that exists somewhere in the application is not automatically injectable everywhere. It must be in the same module, exported by an imported module, or in a global module.

### The module graph

Nest starts from the root module and follows \`imports\` to build the **application graph**. Each module becomes a container with its own providers, controllers and links to imported modules. Providers are instantiated while this graph is built, before the lifecycle hooks run. The startup logs show the order in which modules finish resolving:

\`\`\`text
[InstanceLoader] DbModule dependencies initialized +8ms
[InstanceLoader] AppModule dependencies initialized +1ms
\`\`\`

Setting the \`NEST_DEBUG\` environment variable makes Nest log each dependency it resolves: the class that needs it, the token, and the module where it looks. That is the fastest way to see why a token is not found.

---

## 3. Custom providers: \`useClass\`, \`useValue\`, \`useFactory\`, \`useExisting\`

Custom providers separate the token from the implementation. They are how you inject configuration, third-party clients, and interfaces.

### \`useClass\`: choose the implementation

\`\`\`ts
const mailerProvider = {
  provide: Mailer,
  useClass: process.env.NODE_ENV === 'test' ? FakeMailer : SmtpMailer,
};

@Module({ providers: [mailerProvider] })
export class MailModule {}
\`\`\`

Any class that asks for \`Mailer\` receives an instance of the chosen class. Nest instantiates that class and resolves its own dependencies.

### \`useValue\`: inject a constant or an existing object

\`\`\`ts
{ provide: 'APP_CONFIG', useValue: { port: 3000, env: 'production' } }
\`\`\`

\`useValue\` is also the usual way to provide a mock in tests, and to put an object created outside Nest (for example a client from another library) into the container.

### \`useFactory\`: compute the value, optionally from other providers

A factory returns the value. Its \`inject\` array lists the tokens Nest resolves and passes as arguments, in the same order:

\`\`\`ts
const connectionProvider = {
  provide: 'CONNECTION',
  useFactory: async (config: ConfigService) => {
    const url = config.getOrThrow<string>('DATABASE_URL');
    return Database.connect(url); // factories can be async
  },
  inject: [ConfigService],
};
\`\`\`

A factory can be \`async\`. Nest waits for the returned promise before creating the providers that depend on it, which is how you inject a connection that must be established first. The docs cover this in the *Async providers* chapter.

An entry in \`inject\` can be marked optional with \`{ token: 'X', optional: true }\`; the factory then receives \`undefined\` if that provider is missing.

The lab confirmed the order and the injection. A factory for a \`CONFIG\` symbol received a \`CLOCK\` provider and built its value from it:

\`\`\`ts
{ provide: CONFIG, useFactory: (clock: () => string) => new Config('env-at-' + clock()), inject: [CLOCK] },
{ provide: CLOCK, useValue: () => 'fixed' },
\`\`\`

\`\`\`text
factory result: env-at-fixed | alias same instance: true | optional missing: undefined
\`\`\`

### \`useExisting\`: an alias

\`useExisting\` makes one token point to another provider that is already registered. Both tokens resolve to the same instance:

\`\`\`ts
{ provide: 'CLOCK_ALIAS', useExisting: CLOCK }
\`\`\`

In the lab, \`app.get('CLOCK_ALIAS') === app.get(CLOCK)\` was \`true\`. This is useful when old code injects a token by one name and new code by another, or when an interface token should resolve to an existing class provider.

### Tokens: strings, symbols and abstract classes

For non-class providers, the token is usually a string or a \`Symbol\`, and the consumer names it with \`@Inject()\`:

\`\`\`ts
export const MAILER = Symbol('MAILER');

@Injectable()
export class NotificationsService {
  constructor(@Inject(MAILER) private readonly mailer: Mailer) {}
}
\`\`\`

Symbols are unique, so two libraries cannot accidentally use the same token. Strings are readable in error messages but can collide if two modules pick the same string.

An **abstract class** exists at runtime, so it can be both the TypeScript type and the token:

\`\`\`ts
export abstract class Mailer {
  abstract send(to: string, body: string): Promise<void>;
}

@Module({
  providers: [{ provide: Mailer, useClass: SmtpMailer }],
  exports: [Mailer],
})
export class MailModule {}

@Injectable()
export class NotificationsService {
  constructor(private readonly mailer: Mailer) {} // no @Inject needed
}
\`\`\`

The trade-off: an abstract class is simpler to inject and keeps the contract and the token together, but it couples the token to a class in your codebase. A symbol token keeps the contract as a plain interface, which fits a hexagonal core that should not import framework or infrastructure classes.

### \`@Optional()\`

\`@Optional()\` tells Nest to inject \`undefined\` instead of failing when the provider is not registered:

\`\`\`ts
constructor(@Optional() @Inject('METRICS') private readonly metrics?: Metrics) {}
\`\`\`

The class must handle \`undefined\`. In the lab, \`@Optional() @Inject('MISSING')\` produced \`undefined\` and the application started.

One version detail matters when you upgrade: in NestJS 12, Nest reads \`@Optional()\` markers from the class that declares the constructor. A subclass that declares its own constructor no longer inherits the markers of its parent, so a missing optional dependency throws instead of becoming \`undefined\`. Since 12.1, a subclass without its own constructor keeps the parent's markers, as in v11. The migration guide says 12.0.x dropped them in that case too.

### Property injection

\`@Inject()\` can also be placed on a property. The docs recommend it mainly for base classes, where passing dependencies through \`super()\` in every subclass is cumbersome. Otherwise, constructor injection is preferred because the constructor lists every dependency.

---

## 4. Modules: encapsulation, exports, global modules and dynamic modules

### Encapsulation

A module encapsulates its providers. A provider can be injected only inside the module that declares it, unless the module exports it and the consuming module imports that module:

\`\`\`ts
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}

@Module({
  imports: [PrismaModule],
  providers: [UsersService],
})
export class UsersModule {}
\`\`\`

The exported providers are the module's public API. Modules can also re-export an imported module, so importing the re-exporting module gives access to the re-exported module's exports.

### Registering a provider in several modules creates several instances

"Singleton" in Nest means one instance **per registration**, not necessarily one instance in the whole process. If two modules each list \`PrismaService\` in their own \`providers\`, each module creates its own instance. The modules docs warn about this: multiple instances increase memory usage and can cause inconsistent state if the service holds state. For a database client, each instance also means a separate connection pool.

The lab reproduced it with a \`PrismaLike\` provider that counts its instances:

\`\`\`text
PrismaLike instance #2 initialized
PrismaLike instance #3 initialized
PrismaLike instance #1 initialized
registered per module -> UserService db #2, ListService db #3, total instances created: 3
PrismaLike instance #1 initialized
shared PrismaModule -> UserService db #1, ListService db #1, total instances created: 1
\`\`\`

With \`PrismaLike\` listed in \`AppModule\`, \`UserModule\` and \`ListModule\`, three instances were created. With one \`PrismaModule\` that provides and exports it, both services received instance #1.

### Global modules

\`@Global()\` makes a module's exported providers available everywhere without importing it:

\`\`\`ts
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
\`\`\`

A global module must be imported once, usually in the root module. The docs advise against making everything global: explicit \`imports\` show which modules depend on which, and global modules hide that coupling. Global modules are reasonable for truly cross-cutting providers such as configuration, logging or a database client.

### Dynamic modules

A static module always provides the same things. A **dynamic module** lets the importing module configure it. It is an object with a \`module\` property plus the metadata to add:

\`\`\`ts
@Module({})
export class IdGeneratorModule {
  static register(options: IdGeneratorModuleOptions): DynamicModule {
    return {
      module: IdGeneratorModule,
      providers: [
        { provide: ID_GENERATOR_OPTIONS, useValue: options },
        IdGenerator,
      ],
      exports: [IdGenerator],
    };
  }
}
\`\`\`

The returned metadata **extends** the metadata in \`@Module()\`, it does not replace it. \`IdGenerator\` injects the options with \`@Inject(ID_GENERATOR_OPTIONS)\`.

By convention in the \`@nestjs/\` packages:

- \`register()\` configures the module for the calling module, and different modules can register it differently.
- \`forRoot()\` configures it once for the whole application.
- \`forFeature()\` reuses the \`forRoot()\` configuration and adjusts part of it for the calling module.

Each usually has an async variant (\`registerAsync()\`, \`forRootAsync()\`) that builds the options through DI, typically with \`imports: [ConfigModule]\`, \`inject: [ConfigService]\` and a \`useFactory\`.

### Dynamic module identity

By default, Nest identifies a dynamic module by object reference. Two calls to \`register()\` produce two objects, so they are two module instances with separate provider instances, even with identical options. To share one instance, store the returned dynamic module in a variable and import that variable, or import it once and re-export it. The option \`moduleIdGeneratorAlgorithm: 'deep-hash'\` makes Nest merge dynamic modules whose serialized definitions are identical.

### \`ConfigurableModuleBuilder\`

Writing \`register\`, \`registerAsync\`, \`forRoot\` and \`forRootAsync\` by hand is repetitive. Since NestJS 9.0, \`ConfigurableModuleBuilder\` generates them:

\`\`\`ts
// mail.module-definition.ts
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<MailModuleOptions>()
    .setClassMethodName('forRoot')
    .build();

// mail.module.ts
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule extends ConfigurableModuleClass {}
\`\`\`

The module then supports \`MailModule.forRoot({...})\` and \`MailModule.forRootAsync({ imports, inject, useFactory })\`, and \`MailService\` injects the options with \`@Inject(MODULE_OPTIONS_TOKEN)\`. The async options accept exactly one of \`useFactory\`, \`useClass\` or \`useExisting\`.

---
## 5. Injection scopes: \`DEFAULT\`, \`REQUEST\` and \`TRANSIENT\`

### The three scopes

| Scope | Lifetime | Instances |
| --- | --- | --- |
| \`Scope.DEFAULT\` | The application | One per registration, shared by every consumer and every request |
| \`Scope.REQUEST\` | One incoming request | A new instance for each request, garbage-collected after the request is handled |
| \`Scope.TRANSIENT\` | The consumer | A new instance for each class that injects it |

\`\`\`ts
@Injectable({ scope: Scope.REQUEST })
export class RequestContextService {}

// custom provider
{ provide: 'LOGGER', useClass: LoggerService, scope: Scope.TRANSIENT }
\`\`\`

The docs recommend the singleton scope for most use cases, because the instance is created once at startup and reused. They also point out why singletons are safe in Node.js: unlike a multi-threaded server that handles each request on its own thread, Node.js runs your JavaScript on one thread, and providers are shared across requests by design. Sharing is only a problem if a singleton stores **request-specific mutable state** in its fields, because concurrent requests would overwrite each other's data.

Request and transient scopes were added in NestJS 6.0.

Controllers can have a scope too, but only \`DEFAULT\` or \`REQUEST\`. Since NestJS 12.7, a controller declared with \`Scope.TRANSIENT\` logs a warning at startup, because nothing injects a controller, so it would never be constructed.

Some providers must stay singletons. The docs mention Passport strategies and cron controllers as examples of providers that should not be request-scoped or depend on request-scoped providers.

### Scope bubbling: \`REQUEST\` spreads up the injection chain

The most important rule about request scope: **a provider that depends on a request-scoped provider becomes request-scoped itself**, even if it is declared as a singleton. The docs call this the scope hierarchy: "The \`REQUEST\` scope bubbles up the injection chain."

In the Nest source, each provider wrapper computes whether its dependency tree is static (\`isDependencyTreeStatic\`). A provider declared with \`Scope.REQUEST\` is not static, and any provider that has a non-static dependency is not static either. Non-static providers are created per request context instead of once.

The lab shows it. \`RequestScoped\` is declared with \`Scope.REQUEST\`. \`SingletonService\` is a normal singleton that injects it, and \`AppController\` injects \`SingletonService\`. \`Repo\` is a singleton that does not depend on anything request-scoped. Each instance gets an incrementing id:

\`\`\`text
Repo constructed #1
request 1 {"controller":1,"service":1,"requestScoped":1,"repo":1,...}
request 2 {"controller":2,"service":2,"requestScoped":2,"repo":1,...}
request 3 {"controller":3,"service":3,"requestScoped":3,"repo":1,...}
\`\`\`

The controller and the service got new ids on every request, even though neither is declared request-scoped. \`Repo\` kept id 1, because it is below \`RequestScoped\` in the chain, not above it. The bubble goes **up** toward the consumers, not down toward the dependencies.

This is why one request-scoped provider deep in the graph can be expensive: if many services depend on it, directly or indirectly, all of them and their controllers are recreated per request.

### \`TRANSIENT\` does not bubble

Transient providers behave differently. Each consumer gets its own instance, but the consumer does not become transient. The same lab injected a transient \`TransientLogger\` into two singleton consumers, \`ConsumerA\` and \`ConsumerB\`, into the controller, and into a singleton \`TransientParent\`:

\`\`\`text
request 1 {...,"transientInA":1,"transientInB":2,"transientInController":4,"transientParentLog":3}
request 2 {...,"transientInA":1,"transientInB":2,"transientInController":5,"transientParentLog":3}
request 3 {...,"transientInA":1,"transientInB":2,"transientInController":6,"transientParentLog":3}
\`\`\`

- \`ConsumerA\` always received logger #1 and \`ConsumerB\` always received logger #2: one instance per consumer.
- \`TransientParent\` is a singleton, so it was created once and kept its logger #3 across requests.
- The controller is request-scoped because of \`SingletonService\`, so it is recreated on each request, and each new controller instance received a new logger (#4, #5, #6). A transient injected into a request-scoped consumer is therefore new on every request as well.

Since NestJS 12.7, a transient provider injected into other transient providers gets one instance per consumer, including inside request-scoped and durable trees; the release notes say that before, it could get one per request.

A typical use of transient scope is a logger or metrics helper that wants to know which class uses it. Nest provides the \`INQUIRER\` token for that: a transient provider that injects \`INQUIRER\` receives the instance that injected it, and can read its class name.

### Injecting the request: \`REQUEST\`

A request-scoped provider can inject the current request object:

\`\`\`ts
import { Inject, Injectable } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import type { Request } from 'express';

@Injectable()
export class TenantService {
  constructor(@Inject(REQUEST) private readonly request: Request) {}

  get tenantId(): string {
    return String(this.request.headers['x-tenant-id'] ?? '');
  }
}
\`\`\`

\`REQUEST\` is itself request-scoped, so any provider that injects it becomes request-scoped, and so do its consumers. In GraphQL applications the equivalent token is \`CONTEXT\` from \`@nestjs/graphql\`. Since NestJS 12, WebSocket gateways support request-scoped providers, with the scope tied to the socket connection rather than to a single message.

### The performance cost

The docs are direct: request-scoped providers "affect application performance". Nest caches metadata, but it still has to create an instance of each request-scoped class, and of everything that became request-scoped through bubbling, on every request. Those instances become garbage after the response. The docs add that a properly designed application using request-scoped providers "should not see latency increase by more than ~5%", and strongly recommend the default scope unless a provider must be request-scoped.

The practical reading for an interview:

- The cost is real but usually moderate, not catastrophic by itself. It grows with the number of providers that become request-scoped through bubbling and with traffic.
- The bigger risk is often **design**: request-scoped providers cannot be used by providers that must be singletons, they do not receive lifecycle hooks (chapter 9), they make unit tests harder, and they tie code to the HTTP request.
- Measure before and after if you introduce request scope in a hot path.

### When request scope is legitimate

The docs list per-request caching (for example in GraphQL), request tracking and multi-tenancy as edge cases where a request lifetime is desired. Multi-tenancy is the classic case from the tips: a provider that picks a database connection or schema from the tenant of the current request. Even there, durable providers (chapter 6) or passing the tenant explicitly are often better.

If you only need the logged-in user, you do not need request scope. Read the user in the controller with a parameter decorator and pass it to the service as an argument:

\`\`\`ts
@Get('me')
me(@CurrentUser() user: AuthUser) {
  return this.usersService.profile(user.id);
}
\`\`\`

The service stays a singleton, is easy to test with a plain argument, and can be reused from a queue processor where there is no HTTP request.

---

## 6. Alternatives for request context: durable providers and \`AsyncLocalStorage\`

### Durable providers

Durable providers, added in NestJS 9.0, reduce the cost of request scope when requests can be grouped. In a multi-tenant app with 10 tenants, you do not need a new DI sub-tree per request; you need one sub-tree per tenant, reused by all requests of that tenant.

Two pieces are needed:

1. A **context id strategy** that maps each request to a sub-tree. Requests with the same tenant get the same context id.
2. The \`durable: true\` flag on providers declared with \`Scope.REQUEST\`.

\`\`\`ts
const tenants = new Map<string, ContextId>();

class AggregateByTenantContextIdStrategy implements ContextIdStrategy {
  attach(contextId: ContextId, request: Request) {
    const tenantId = String(request.headers['x-tenant-id']);
    if (!tenants.has(tenantId)) tenants.set(tenantId, ContextIdFactory.create());
    const tenantSubTreeId = tenants.get(tenantId)!;
    return {
      resolve: (info: HostComponentInfo) =>
        info.isTreeDurable ? tenantSubTreeId : contextId,
      payload: { tenantId },
    };
  }
}

ContextIdFactory.apply(new AggregateByTenantContextIdStrategy());
\`\`\`

\`\`\`ts
@Injectable({ scope: Scope.REQUEST, durable: true })
export class TenantConfig {
  constructor(@Inject(REQUEST) private readonly payload: { tenantId: string }) {}
}
\`\`\`

The lab ran this with and without the strategy:

\`\`\`text
durable flag but no strategy: [{"tenantConfig":1,...},{"tenantConfig":2,...},{"tenantConfig":3,...}]
durable with tenant strategy: [{"tenant":"acme","tenantConfig":1,"payload":{"tenantId":"acme"}},{"tenant":"acme","tenantConfig":1,...},{"tenant":"globex","tenantConfig":2,"payload":{"tenantId":"globex"}},{"tenant":"acme","tenantConfig":1,...}]
non-durable request scope, same tenant twice: [{"perRequest":5},{"perRequest":6}]
\`\`\`

Without a strategy, the durable flag alone changed nothing: each request got a new instance. With the strategy, \`acme\` reused instance #1 across requests, and \`globex\` got its own instance #2. A normal request-scoped provider in the same app still got a new instance on every request.

Details that interviewers may probe:

- Durability bubbles up like request scope, as long as all request-scoped dependencies of a provider are durable.
- When a durable provider injects \`REQUEST\`, it receives the strategy's \`payload\`, not the HTTP request. If the controller is durable, \`REQUEST\` is the payload for every provider of that request, including non-durable request-scoped guards, interceptors and pipes. Since 12.7.5, Nest warns when a durable provider injects \`REQUEST\` but the strategy returns no payload, because the provider is shared and could keep the request of the first caller.
- The docs warn that the map-per-tenant strategy is not ideal for a very large number of tenants, because each tenant keeps its sub-tree in memory.

### \`AsyncLocalStorage\`: request context without request scope

Node.js \`AsyncLocalStorage\` keeps a store that follows the chain of asynchronous calls started inside \`als.run(store, callback)\`. In Nest, a middleware can start a store for each request, and any singleton service can read it later:

\`\`\`ts
// middleware registered for all routes
this.als.run({ requestId: req.headers['x-request-id'], userId: undefined }, () => next());

// anywhere downstream, in a singleton service
const store = this.als.getStore();
\`\`\`

Because the store lives in the async context and not in the provider instance, every provider stays a singleton. The Nest docs describe \`AsyncLocalStorage\` as an alternative to request-scoped providers that avoids some of their limitations, and say it works the same way in HTTP handlers, microservice message handlers and queue jobs when the store is set up for those entry points.

The community package **nestjs-cls** wraps \`AsyncLocalStorage\` in a \`ClsModule\`. It can mount its middleware automatically, supports other transports, and exposes an injectable \`ClsService\`:

\`\`\`ts
ClsModule.forRoot({
  global: true,
  middleware: {
    mount: true,
    setup: (cls, req) => cls.set('requestId', req.headers['x-request-id']),
  },
})

// in a singleton service
this.cls.get('requestId');
\`\`\`

NestJS 12 also introduced \`@nestjs/observe\`, whose \`TracerService\` exposes a store per request, message or job, including BullMQ consumers, through \`setAttribute()\` and \`getAttribute()\`.

Trade-offs of \`AsyncLocalStorage\`:

- It is implicit. A reader cannot see from a method signature that it uses request data, while a method parameter makes it explicit.
- The store is \`undefined\` outside a request, for example in startup hooks, unless you open a context yourself.
- It adds a small overhead per async operation, usually far smaller than rebuilding a DI sub-tree.

A good interview answer: prefer passing request data as parameters; use \`AsyncLocalStorage\` (or nestjs-cls) when the data is needed deep in the call stack, such as a request id for logs or a tenant id for queries; reserve request scope for cases where the provider instance itself must be different per request.

### \`ModuleRef\` for scoped providers

\`ModuleRef\` gives access to the container. \`moduleRef.get(Token)\` returns a singleton, but it cannot return scoped providers. For those, use \`await moduleRef.resolve(Token, contextId)\`, which creates an instance in the DI sub-tree identified by \`contextId\`. Without a context id, each call creates a new sub-tree. \`ContextIdFactory.getByRequest(request)\` returns the context id of the current request, so a singleton can resolve the request-scoped instance for that request. This is occasionally useful, but it is also a sign that the design mixes lifetimes.

---

## 7. Circular dependencies and \`forwardRef\`

### What a circular dependency is

A circular dependency happens when two classes need each other, directly or through a chain: \`A -> B -> A\`. It can happen between providers or between modules. It can also happen between **files**: two files that import each other can leave a class \`undefined\` at the moment Nest reads the metadata, even if the providers do not depend on each other. The docs specifically warn against barrel files (\`index.ts\`) for modules and providers.

### Why it fails without help

Nest resolves dependencies from the constructor metadata. If \`A\` needs \`B\` and \`B\` needs \`A\`, one of the two classes may not be initialized yet when the other file is evaluated, or Nest cannot decide which one to create first.

### \`forwardRef\`

\`forwardRef()\` wraps a reference in a function, so it is evaluated later, when both classes exist:

\`\`\`ts
@Injectable()
export class ListsService {
  constructor(
    @Inject(forwardRef(() => UsersService))
    private readonly users: WrapperType<UsersService>,
  ) {}
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(forwardRef(() => ListsService))
    private readonly lists: WrapperType<ListsService>,
  ) {}
}

// wrapper-type.ts
export type WrapperType<T> = T;
\`\`\`

The lab confirmed that both sides receive each other:

\`\`\`text
forwardRef: A.b.name() = B | B.a === A: true
\`\`\`

There is a trap here. When \`A\` and \`B\` were declared in the same file and the constructor parameter was typed as \`B\`, the compiled code crashed before Nest even started:

\`\`\`text
ReferenceError: Cannot access 'B' before initialization
    at __metadata("design:paramtypes", [B])
\`\`\`

The decorator metadata refers to \`B\` when the class is defined, and \`B\` was still in the temporal dead zone. The docs explain the fix: type the parameter as \`WrapperType<T>\`, an alias equal to \`T\`, imported with \`import type\`. TypeScript then emits \`Object\` instead of the class for that parameter, and \`@Inject(forwardRef(...))\` supplies the real token. The same problem happens across files that import each other in ESM projects.

Since NestJS 12.8.0, a factory that lists a \`forwardRef()\` in \`inject\` waits for that dependency, and a real circular dependency with \`forwardRef()\` on only one side throws a \`CircularDependencyException\` at startup. The same release made a cycle between transient providers throw instead of hanging startup.

For modules, use \`forwardRef\` on both sides of the import:

\`\`\`ts
@Module({ imports: [forwardRef(() => ListsModule)] })
export class UsersModule {}

@Module({ imports: [forwardRef(() => UsersModule)] })
export class ListsModule {}
\`\`\`

If the providers are circular, both the modules and the providers need \`forwardRef()\`.

### The quirks of \`forwardRef\`

The circular dependency docs describe an implementation detail with real consequences. A class that has a \`forwardRef()\` constructor dependency is not injected as the object its constructor ran on. Nest creates a placeholder first and copies onto it the properties the constructor set. As a result:

- The class cannot use \`#private\` fields.
- \`this\` captured in the constructor, for example in an event listener or a timer, refers to an object the rest of the application never receives.
- The order of instantiation is indeterminate, so constructors must not depend on which one runs first.
- Circular dependencies that involve request-scoped providers can lead to undefined dependencies.

### Why it is a design smell

A cycle usually means two modules share responsibilities that should be separated. Common fixes:

- **Extract a third provider** that both depend on, for example a repository or a domain service with the shared logic.
- **Invert one direction**: instead of \`UsersService\` calling \`ListsService\`, have \`ListsService\` call \`UsersService\`, or move the orchestration to a use case that calls both.
- **Use events**: one module emits an event and the other reacts, so neither imports the other.
- **Use \`ModuleRef\`** to look up one side lazily in \`onModuleInit\`, which breaks the constructor cycle but hides the dependency.

\`forwardRef\` makes the cycle work, but it keeps the coupling. In an interview, say that you would use it to unblock, and then refactor.

---
## 8. Lifecycle hooks

### The hooks

Nest manages the lifecycle of the application and of every provider, controller and module. A class opts into a lifecycle event by implementing the corresponding method. The interfaces (\`OnModuleInit\`, \`OnApplicationBootstrap\`, and so on) are optional, because interfaces disappear at runtime, but they give type checking.

| Hook | When it runs |
| --- | --- |
| \`onModuleInit()\` | Once the host module's dependencies have been resolved |
| \`onApplicationBootstrap()\` | Once all modules have been initialized, before the application starts listening for connections |
| \`onModuleDestroy()\` | When the application is shutting down, after a termination signal or \`app.close()\` |
| \`beforeApplicationShutdown()\` | After all \`onModuleDestroy()\` hooks complete; afterwards Nest closes existing connections |
| \`onApplicationShutdown()\` | After the connections are closed, as the last step |

The lifecycle hooks exist since NestJS 6.0, and \`beforeApplicationShutdown\` was added in 6.6.

The startup hooks run when you call \`app.listen()\` or \`app.init()\`, or when you create a standalone application context. The shutdown hooks run when you call \`app.close()\`, or when the process receives a signal **and** shutdown hooks are enabled.

### Order

The docs describe the order between modules: Nest calls \`onModuleInit()\` and \`onApplicationBootstrap()\` module by module, ordered by each module's distance from the root module in the import graph. The most deeply imported modules, and global modules, go first, and the root module goes last. Shutdown hooks run in the reverse order.

Inside a module, NestJS 12 changed the order. The v12 migration guide says lifecycle hooks "are now called by component hierarchy level", which can change the order between related providers. In the Nest 12.8 source, each provider gets a \`hierarchyLevel\` equal to the depth of its dependency chain plus one, and hooks within a module run level by level, dependencies first. On shutdown, the levels run in reverse, so a provider is destroyed before the providers it depends on.

The lab logged every hook of a small app with \`DbModule\` imported by \`AppModule\`:

\`\`\`text
  151ms Database.onModuleInit (connected)
  152ms DbModule.onModuleInit
  152ms AppModule.onModuleInit
  153ms DbModule.onApplicationBootstrap
  153ms QueueWorker.onApplicationBootstrap (start consuming)
  153ms AppModule.onApplicationBootstrap
[Nest] ... LOG [NestApplication] Nest application successfully started +53ms
  156ms listening
\`\`\`

Observations:

- \`Database.onModuleInit\` waited 50 ms on purpose, and everything after it waited too: Nest **awaits** async hooks.
- \`Database\` ran before \`DbModule\`, its host module, and the imported \`DbModule\` ran before the root \`AppModule\`.
- All \`onModuleInit\` hooks finished before any \`onApplicationBootstrap\` hook started.
- The "successfully started" log comes after the bootstrap hooks, and \`listen()\` resolved after that.

Shutdown with \`app.close()\`:

\`\`\`text
  183ms calling app.close()
  183ms QueueWorker.onModuleDestroy
  183ms AppModule.onModuleDestroy
  183ms Database.onModuleDestroy
  184ms QueueWorker.beforeApplicationShutdown signal=undefined (draining)
  284ms QueueWorker drained
  286ms Database.onApplicationShutdown signal=undefined
  286ms app.close() returned
\`\`\`

- All \`onModuleDestroy\` hooks ran before \`beforeApplicationShutdown\`, and \`onApplicationShutdown\` ran last.
- \`QueueWorker\` depends on \`Database\`, and its \`onModuleDestroy\` ran before \`Database.onModuleDestroy\`: dependents are torn down before their dependencies.
- \`beforeApplicationShutdown\` waited for the 100 ms drain, because Nest awaits the returned promise.
- \`app.close()\` returned only after the last hook finished.

### Async hooks

Startup hooks can be \`async\`. Nest waits for the promise, so a database connection opened in \`onModuleInit\` is ready before the application accepts requests. If the promise rejects, startup fails. Shutdown hooks can also be async, and Nest waits for them before moving to the next phase.

A practical rule: put connection setup in \`onModuleInit\`, and start background consumers in \`onApplicationBootstrap\`, when every module is initialized.

### \`enableShutdownHooks\` and signals

By default, Nest does **not** listen to process signals. The docs explain that shutdown hook listeners consume resources, and that running several Nest apps in one process, for example in parallel tests, can trigger warnings about too many listeners.

\`\`\`ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
\`\`\`

Without \`enableShutdownHooks()\`, a \`SIGTERM\` ends the process immediately and no shutdown hook runs. The lab sent \`SIGTERM\` to an app that did not enable them:

\`\`\`text
  132ms listening
  154ms waiting for signal
exit=143
\`\`\`

No destroy hook was logged. Exit code 143 means the process was terminated by \`SIGTERM\` (128 + 15).

With \`enableShutdownHooks()\` and \`SIGTERM\`:

\`\`\`text
  158ms sending SIGTERM to self
  159ms QueueWorker.onModuleDestroy
  159ms AppModule.onModuleDestroy
  159ms Database.onModuleDestroy
  159ms QueueWorker.beforeApplicationShutdown signal=SIGTERM (draining)
  260ms QueueWorker drained
  261ms Database.onApplicationShutdown signal=SIGTERM
exit=143
\`\`\`

Now every shutdown hook ran, and \`beforeApplicationShutdown\` and \`onApplicationShutdown\` received \`"SIGTERM"\`. In the Nest source, after the shutdown sequence finishes, Nest removes its signal listeners and sends the same signal to itself again (\`process.kill(process.pid, signal)\`), so the process ends with the signal's default behavior. That is why the exit code is still 143. With the option \`useProcessExit\`, Nest calls \`process.exit(0)\` instead, which is useful when async loggers need the \`exit\` event to flush.

By default, \`enableShutdownHooks()\` listens to every signal in the \`ShutdownSignal\` enum, which includes \`SIGHUP\`, \`SIGINT\`, \`SIGQUIT\`, \`SIGTERM\` and others. You can pass a list to listen only to some of them.

Other details:

- \`app.close()\` does not terminate the process by itself. If timers, open connections or workers keep the event loop busy, the process stays alive.
- On Windows, \`SIGTERM\` never works, and \`SIGINT\` does.
- If a signal arrives while \`app.close()\` is already running, Nest reuses the shutdown in progress instead of starting a second one.
- The migration guide for v12 notes that the Express adapter now drains in-flight requests on shutdown.

### Graceful shutdown with BullMQ workers and database connections

Graceful shutdown is the same idea as in Go (*Safe concurrency in Go*, chapter 8): when the process receives \`SIGTERM\` during a deploy or a scale-in, stop taking new work, let in-flight work finish, release resources, and exit before the platform kills the process.

In Nest, the lifecycle hooks give you the phases:

1. **\`onModuleDestroy\`**: stop taking new work. For BullMQ, this is where \`@nestjs/bullmq\` closes its workers.
2. **\`beforeApplicationShutdown\`**: finish or drain work that still needs other resources, while connections are still open.
3. Nest closes the HTTP server and existing connections.
4. **\`onApplicationShutdown\`**: close remaining resources, such as database connections, after no request can use them anymore.

**BullMQ.** The BullMQ docs say \`await worker.close()\` performs a graceful shutdown, and that in TypeScript it waits for active jobs to finish without a built-in timeout. In \`@nestjs/bullmq\` 12.1, the explorer that registers \`@Processor()\` workers implements \`onModuleDestroy\` and closes every worker there. A comment in that source explains the order: it runs in \`onModuleDestroy\`, the first shutdown phase, "so the jobs in flight finish before the queues close (they do so in \`onApplicationShutdown\`)". The queue providers close the queues in \`onApplicationShutdown\`. So if shutdown hooks are enabled, a Nest app with BullMQ workers already waits for active jobs when it receives \`SIGTERM\`. If they are not enabled, the process exits at once, and active jobs are left to BullMQ's stalled-job recovery.

Because \`worker.close()\` has no timeout in TypeScript, a job that never finishes can keep shutdown waiting until the platform sends \`SIGKILL\`. Keep jobs bounded, and keep the platform's termination grace period longer than the normal drain time. On Kubernetes, the default grace period is 30 seconds ([Kubernetes Pod Lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)).

**Rolling updates on Kubernetes.** When a Pod is deleted, the kubelet starts shutting down its containers and, at the same time, the control plane marks the Pod as terminating in the EndpointSlices of the matching Services ([Termination of Pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/)). These two changes are not synchronized, so kube-proxy, ingress controllers and load balancers can keep sending new requests to the Pod for a few seconds after \`SIGTERM\`. If the app closes its HTTP server immediately, those requests fail with connection refused or a 502 from a proxy. The pattern is to make the readiness check fail, or to add a \`preStop\` hook with a short \`sleep\`, and wait briefly while continuing to serve requests; only then stop accepting connections and drain the requests in flight. A \`preStop\` hook finishes before the container receives \`SIGTERM\`, and its duration counts against the termination grace period ([Container Lifecycle Hooks](https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/)). In Nest, a singleton can flip a readiness flag in \`beforeApplicationShutdown()\` and wait a few seconds there, because Nest closes the HTTP server only after that hook. \`@nestjs/terminus\` does the same in \`beforeApplicationShutdown()\`: its health checks return 503 with the status \`'shutting_down'\`, and \`TerminusModule.forRoot({ gracefulShutdownTimeoutMs })\` delays shutdown for that long on \`SIGTERM\` ([Terminus](https://docs.nestjs.com/recipes/terminus)). The default is \`0\`, and this requires \`enableShutdownHooks()\`. Both come after \`onModuleDestroy()\`, where \`@nestjs/bullmq\` already closes its workers, so a \`preStop\` hook is the way to delay the whole Nest shutdown sequence.

**Database connections.** The Nest Prisma docs show \`$disconnect()\` in \`onModuleDestroy()\` and \`app.enableShutdownHooks()\` in \`main.ts\`, so the connection closes on \`SIGTERM\` too. Prisma disconnects automatically when the process ends, so this is about closing cleanly rather than correctness, but it matters when you want connections released before exit.

A custom worker or resource can follow the same pattern:

\`\`\`ts
@Injectable()
export class ReportWorker implements BeforeApplicationShutdown, OnApplicationShutdown {
  private readonly logger = new Logger(ReportWorker.name);

  constructor(
    private readonly worker: Worker,
    private readonly prisma: PrismaService,
  ) {}

  async beforeApplicationShutdown(signal?: string) {
    this.logger.log(\`Draining worker on \${signal}\`);
    await this.worker.close(); // waits for the active job
  }

  async onApplicationShutdown() {
    await this.prisma.$disconnect();
  }
}
\`\`\`

---

## 9. Which hooks do not run for request-scoped providers

The lifecycle docs state that the lifecycle hooks "are not triggered for request-scoped classes". Request-scoped classes are not tied to the application lifecycle: they are created for each request and garbage-collected after the response is sent.

In the lab, a request-scoped provider implemented \`OnModuleInit\` and \`OnModuleDestroy\`, and the controller injected it so that it was created on each request. Neither hook was ever logged, at startup, during the request, or at shutdown.

Consequences:

- A request-scoped provider cannot open a resource in \`onModuleInit\` and close it in \`onModuleDestroy\`. If it acquires something, it has to release it within the request, or rely on garbage collection.
- Because of scope bubbling, a singleton that injects a request-scoped provider becomes request-scoped, and **loses its lifecycle hooks too**. A service that closes a connection in \`onModuleDestroy\` would silently stop doing so if someone injects a request-scoped provider into it. The lab confirmed this: a default-scoped provider injected a request-scoped provider, and another default-scoped provider depended on it indirectly. Both were created once per request, and across two requests neither received any of the five lifecycle hooks. A plain singleton in the same app received all five, from \`onModuleInit\` through \`onModuleDestroy\` to \`onApplicationShutdown\`.
- The source confirms the mechanism: the hook runners skip wrappers whose dependency tree is not static (\`isDependencyTreeStatic()\`).

This is another reason to keep request data out of the DI scope: a singleton with \`AsyncLocalStorage\` keeps its lifecycle hooks.

---

## 10. Common dependency errors

### "Nest can't resolve dependencies of the X (?)"

The most common startup error looks like this:

\`\`\`text
Nest can't resolve dependencies of the UsersService (?). Please make sure that the argument PrismaService at index [0] is available in the UsersModule module.
\`\`\`

The \`?\` marks the parameter that could not be resolved, and the index tells you which one. Checklist:

1. **Is the provider registered?** It must be in the \`providers\` array of that module.
2. **Is it exported?** If it lives in another module, that module must export it, and the current module must import that module (or the provider must be global).
3. **Is the token the same?** A string token with a typo, or a different \`Symbol\`, is a different token.
4. **Is it a provider in \`imports\`?** Putting a service class in \`imports\` is a common mistake; services go in \`providers\`.
5. **Self-injection?** A provider cannot inject itself.

### The dependency is \`undefined\` at runtime

When the error says "the argument at index [0]" without a token name, and "available in the current module", the token was \`undefined\` or \`Object\`. Causes: an interface or type used as a dependency, \`import type\` for a class, or a circular file import that left the class uninitialized.

### Missing decorator metadata

As shown in chapter 2, if \`emitDecoratorMetadata\` is not enabled, Nest may start with \`undefined\` dependencies and only warn. If a dependency is \`undefined\` at runtime without a startup error, check the compiler and \`tsconfig.json\`.

### Circular dependency between modules

\`\`\`text
Nest cannot create the UsersModule instance.
The module at index [0] of the UsersModule "imports" array is undefined.
\`\`\`

The causes are a circular dependency between modules, or an import that is \`undefined\`, often because of a wrong import path or a barrel file.

### Duplicate \`@nestjs/core\` in a monorepo

If a monorepo loads two copies of \`@nestjs/core\`, Nest can fail to resolve internal providers such as \`ModuleRef\`. The fix is to make sure only one copy is installed.

### Debugging

Set \`NEST_DEBUG=1\` to log dependency resolution, and use the Nest Devtools graph to see modules and providers.

---

## 11. Testing with \`Test.createTestingModule\` and \`overrideProvider\`

\`@nestjs/testing\` builds a container from module metadata, so tests use the same DI rules as the application:

\`\`\`ts
const moduleRef = await Test.createTestingModule({
  providers: [SignupService, Mailer],
}).compile();

const service = moduleRef.get(SignupService);
\`\`\`

To replace a provider with a fake, use \`overrideProvider\`:

\`\`\`ts
const sent: string[] = [];

const moduleRef = await Test.createTestingModule({ imports: [UsersModule] })
  .overrideProvider(Mailer)
  .useValue({ send: (to: string) => { sent.push(to); return 'fake'; } })
  .compile();

const service = moduleRef.get(SignupService);
console.log(service.signup('a@example.com'), sent);
\`\`\`

Lab output:

\`\`\`text
signup returned: fake | fake recorded: ["a@example.com"]
\`\`\`

\`overrideProvider\` also supports \`useClass\` and \`useFactory\`. There are similar methods for guards (\`overrideGuard\`), interceptors, pipes and filters, and \`overrideModule\`.

For unit tests of a single class, you often do not need the container at all: constructor injection lets you write \`new SignupService(fakeMailer)\`. The testing module is most useful when you want the real wiring of a module, or for end-to-end tests that create an application with \`moduleRef.createNestApplication()\`.

Request-scoped providers cannot be retrieved with \`module.get()\`. The testing docs show how to spy on \`ContextIdFactory.getByRequest\` so that every request uses a known context id, and then use \`moduleRef.resolve(Token, contextId)\` to get the instance created for the tested request.

Call \`await moduleRef.close()\` or \`await app.close()\` at the end of a test so that shutdown hooks run and connections close.

---
## 12. Bridge to your experience: NestJS in Memora and Book Finder

Your public GitHub account has NestJS backends you can use as concrete examples. Everything below was checked in the code on the default branch.

**Memora (\`memora-chat\`, \`packages/backend\`, NestJS 11)**

- \`PrismaService\` extends \`PrismaClient\` and implements \`OnModuleInit\` and \`OnModuleDestroy\`. \`onModuleInit\` calls \`await this.$connect()\`, and \`onModuleDestroy\` calls \`await this.$disconnect()\`. This is the lifecycle pattern from chapter 8.
- \`main.ts\` does not call \`app.enableShutdownHooks()\`. As the lab showed, without it a \`SIGTERM\` ends the process without running \`onModuleDestroy\`, so the \`$disconnect()\` in \`PrismaService\` only runs when \`app.close()\` is called explicitly. It takes one line in \`main.ts\`, so fix it before you mention it in an interview.
- \`PrismaModule\` provides and exports \`PrismaService\`, and \`AuthModule\`, \`UsersModule\`, \`ChatModule\` and \`MemoryModule\` import it. That gives one shared client, unlike registering it in each module (chapter 4).
- \`AuthModule\` configures \`JwtModule.registerAsync\` with \`imports: [ConfigModule]\`, \`inject: [ConfigService]\` and a \`useFactory\` that reads \`JWT_SECRET\` with \`getOrThrow\`. That is the async dynamic module pattern from chapter 4.
- \`ConfigModule.forRoot({ isGlobal: true })\` makes configuration global.
- Services use plain constructor injection, for example \`ChatService\` receives \`PrismaService\`, \`LlmService\`, \`MemoryService\` and \`UserMemoryExtractionService\`.
- The end-to-end tests use \`Test.createTestingModule\` and \`overrideGuard(JwtAuthGuard)\`, and the unit tests of \`AuthService\` construct it directly with fakes, which constructor injection makes easy.

**Book Finder (\`book-finder-backend\`, NestJS 10)**

- \`PrismaService\` implements \`OnModuleInit\` and connects in \`onModuleInit\`.
- \`PrismaService\` is listed in the \`providers\` of \`AppModule\` and of eight feature modules (\`GenreModule\`, \`StatusModule\`, \`AuthorModule\`, \`ListModule\`, \`BookModule\`, \`AuthorizationModule\`, \`PublisherModule\` and \`UserModule\`). As chapter 4 explains, each registration creates its own instance, so this creates several \`PrismaClient\` instances, each with its own pool. A single \`PrismaModule\` that exports \`PrismaService\` would share one client. Present it as a trade-off you would revisit, not as a failure: it works, but it uses more connections.
- \`ListModule\`, \`UserModule\` and \`StatusModule\` import each other with \`forwardRef()\`, and \`ListService\`, \`UserService\` and \`StatusService\` inject each other with \`@Inject(forwardRef(...))\`. This is a real circular dependency resolved with \`forwardRef\`. A good interview point is how you would remove the cycle, for example by moving the shared checks into \`AuthorizationService\` or a separate query service, so the modules depend in one direction.

**EDGE and EduNex.** At EDGE you implemented PDF text extraction in a worker thread with time and memory limits inside a BullMQ processor. That is a good place to connect lifecycle hooks to graceful shutdown: a worker that is processing a job should be allowed to finish or stop cleanly when the process receives \`SIGTERM\`, which requires \`enableShutdownHooks()\` so that Nest runs the shutdown hooks and \`@nestjs/bullmq\` closes its workers (chapter 8). Do not describe EDGE code you cannot show beyond that sentence.

---

## 13. How to answer Q4 in an interview

When the interviewer asks: *"How do NestJS dependency injection and lifecycle hooks work, and what are the trade-offs of using request-scoped versus default singleton providers?"*, aim for a structured answer of about 90 seconds.

1. **DI basics.** Nest has an IoC container. Providers declare their dependencies in the constructor, and Nest reads the parameter types from decorator metadata, looks up each token in the module or its imports, and injects the instance.
2. **Default singleton.** By default, a provider is a singleton per registration, created at startup and shared across requests. That is efficient and safe in Node.js, as long as singletons do not keep request-specific mutable state.
3. **Custom providers and modules.** Mention tokens, \`useClass\`, \`useValue\`, \`useFactory\` and \`useExisting\`, and that modules encapsulate providers unless they export them.
4. **Scopes.** \`REQUEST\` creates an instance per request and bubbles up to consumers; \`TRANSIENT\` creates one instance per consumer and does not bubble. Request scope costs instantiation per request and disables lifecycle hooks, so use it rarely. For request data, prefer parameters or \`AsyncLocalStorage\`.
5. **Lifecycle.** \`onModuleInit\`, then \`onApplicationBootstrap\` at startup; \`onModuleDestroy\`, \`beforeApplicationShutdown\`, then \`onApplicationShutdown\` at shutdown. Shutdown hooks on \`SIGTERM\` require \`enableShutdownHooks()\`. Use them to drain BullMQ workers and close database connections.

### Example spoken answer

> "NestJS is built around dependency injection. A provider is usually a class marked with Injectable, and it declares what it needs in its constructor. Nest knows the constructor parameter types because TypeScript emits decorator metadata, design:paramtypes, when emitDecoratorMetadata is on. For each dependency, Nest looks up the token in the module, or in the modules it imports if they export it, and injects the instance. If I need an interface, I use a string or symbol token with Inject, or an abstract class, because interfaces don't exist at runtime. Custom providers let me choose how a token is created: useClass, useValue, useFactory with inject, or useExisting as an alias.
>
> By default every provider is a singleton. Nest creates it once when the application starts and shares it across all requests, which is fast and uses little memory. That's safe in Node because requests share one thread, as long as a singleton doesn't store data that belongs to one request in its fields.
>
> There are two other scopes. Request scope creates a new instance for every request, and it bubbles up: a singleton that depends on a request-scoped provider becomes request-scoped too, and so does the controller. Transient scope gives each consumer its own instance, but it doesn't bubble. The trade-off of request scope is that Nest has to instantiate that part of the tree on every request and garbage-collect it afterwards, and request-scoped providers don't get lifecycle hooks. So I avoid it. If I only need the logged-in user, I read it in the controller and pass it as a parameter. If I need request data deep in the call stack, like a request id or a tenant id, I use AsyncLocalStorage, for example with nestjs-cls, and keep everything singleton. Request scope makes sense for things like multi-tenancy, and durable providers can share one sub-tree per tenant instead of one per request.
>
> For lifecycle, onModuleInit runs when a module's dependencies are resolved, and onApplicationBootstrap runs when all modules are initialized, before the app listens. I use them to connect to the database or start consumers. On shutdown, onModuleDestroy runs first, then beforeApplicationShutdown, then Nest closes the connections, and onApplicationShutdown runs last. These shutdown hooks only run on SIGTERM if I call enableShutdownHooks in main. That's important for graceful shutdown: the Nest BullMQ package closes its workers in onModuleDestroy and waits for active jobs, and I close database connections at the end."

### Connecting to your experience

You can add one or two sentences: "In Memora, a NestJS backend I worked on, the Prisma service connects in onModuleInit and disconnects in onModuleDestroy, and PrismaModule exports it so the feature modules share one client. Looking at it again, I would add enableShutdownHooks in main, so the disconnect also runs on SIGTERM. At EDGE I implemented PDF text extraction in a worker thread with time and memory limits inside a BullMQ processor, so graceful shutdown matters there too: the worker should finish or stop cleanly when the process is terminated." Only say what the code shows.

### Common interviewer traps

- Saying Nest creates one instance per class in the whole process. It is one instance per registration, and registering a provider in several modules creates several instances.
- Thinking interfaces can be injected by type. They are erased, so use a token or an abstract class.
- Saying request scope only affects the provider that declares it. It bubbles up to every consumer.
- Saying transient scope bubbles like request scope. It does not.
- Expecting lifecycle hooks on request-scoped providers.
- Forgetting \`enableShutdownHooks()\`, and assuming \`SIGTERM\` runs \`onModuleDestroy\`.
- Using \`forwardRef\` without mentioning that circular dependencies are a design smell.
- Running Nest with a compiler that does not emit decorator metadata and wondering why dependencies are \`undefined\`.`,
  sources: [
    {
      "title": "Providers (dependency injection, optional providers, scopes)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/providers",
      "type": "doc"
    },
    {
      "title": "Modules (encapsulation, global modules, dynamic modules)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/modules",
      "type": "doc"
    },
    {
      "title": "Custom providers (useClass, useValue, useFactory, useExisting, tokens)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/custom-providers",
      "type": "doc"
    },
    {
      "title": "Dynamic modules (forRoot, registerAsync, ConfigurableModuleBuilder, module identity)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/dynamic-modules",
      "type": "doc"
    },
    {
      "title": "Injection scopes (REQUEST, TRANSIENT, scope hierarchy, durable providers)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/injection-scopes",
      "type": "doc"
    },
    {
      "title": "Circular dependency (forwardRef, WrapperType)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/circular-dependency",
      "type": "doc"
    },
    {
      "title": "Lifecycle events (hooks, order, enableShutdownHooks)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/lifecycle-events",
      "type": "doc"
    },
    {
      "title": "Module reference (ModuleRef, resolving scoped providers)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/module-ref",
      "type": "doc"
    },
    {
      "title": "Async Local Storage (custom ALS, nestjs-cls, NestJS Observe)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/recipes/async-local-storage",
      "type": "doc"
    },
    {
      "title": "Common errors (cannot resolve dependency, circular dependency)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/faq/common-errors",
      "type": "doc"
    },
    {
      "title": "Testing (overrideProvider, request-scoped instances)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/fundamentals/testing",
      "type": "doc"
    },
    {
      "title": "Migration guide: NestJS 11 to 12 (lifecycle hook ordering, @Optional)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/migration-guide",
      "type": "doc"
    },
    {
      "title": "Prisma with NestJS (disconnect in onModuleDestroy, enableShutdownHooks)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/data/prisma",
      "type": "doc"
    },
    {
      "title": "Queues (BullMQ consumers and processors)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/application/queues",
      "type": "doc"
    },
    {
      "title": "NestJS releases (v12.0.0 lifecycle hook ordering, v9.0.0 durable providers and ConfigurableModuleBuilder)",
      "author": "NestJS on GitHub",
      "url": "https://github.com/nestjs/nest/releases",
      "type": "doc"
    },
    {
      "title": "NestJS source: injector, instance wrapper and lifecycle hooks",
      "author": "NestJS on GitHub",
      "url": "https://github.com/nestjs/nest/tree/master/packages/core",
      "type": "doc"
    },
    {
      "title": "Inversion of Control Containers and the Dependency Injection pattern",
      "author": "Martin Fowler",
      "url": "https://martinfowler.com/articles/injection.html",
      "type": "article"
    },
    {
      "title": "TSConfig: emitDecoratorMetadata",
      "author": "TypeScript",
      "url": "https://www.typescriptlang.org/tsconfig/emitDecoratorMetadata.html",
      "type": "doc"
    },
    {
      "title": "Decorators (experimentalDecorators)",
      "author": "TypeScript",
      "url": "https://www.typescriptlang.org/docs/handbook/decorators.html",
      "type": "doc"
    },
    {
      "title": "Graceful shutdown of workers",
      "author": "BullMQ Docs",
      "url": "https://docs.bullmq.io/guide/workers/graceful-shutdown",
      "type": "doc"
    },
    {
      "title": "nestjs-cls",
      "author": "Papooch",
      "url": "https://github.com/Papooch/nestjs-cls",
      "type": "doc"
    },
    {
      "title": "AsyncLocalStorage",
      "author": "Node.js Docs",
      "url": "https://nodejs.org/api/async_context.html",
      "type": "doc"
    },
    {
      "title": "Pod Lifecycle (default termination grace period, readiness probes)",
      "author": "Kubernetes Docs",
      "url": "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/",
      "type": "doc"
    },
    {
      "title": "Termination of Pods (preStop, SIGTERM and EndpointSlices)",
      "author": "Kubernetes Docs",
      "url": "https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/",
      "type": "doc"
    },
    {
      "title": "Container Lifecycle Hooks (preStop and grace period)",
      "author": "Kubernetes Docs",
      "url": "https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/",
      "type": "doc"
    },
    {
      "title": "Terminus (readiness checks and graceful shutdown timeout)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/recipes/terminus",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "Demystifying Dependency Injection: Angular vs NestJS - Kamil Mysliwiec | NG-DE 2019",
      "channel": "NG-DE Conference",
      "url": "https://www.youtube.com/watch?v=vYFhHVMetPg",
      "duration": "27:08"
    },
    {
      "title": "Beyond TypeScript Metadata: Dependency Injection in Angular and Nest | Kamil Mysliwiec | NG-MY 2019",
      "channel": "NG-MY Conference",
      "url": "https://www.youtube.com/watch?v=hXzQGTEYNeE",
      "duration": "27:52"
    },
    {
      "title": "Dependency Injection in Nest and Angular: Intersection & Mismatch - Kamil Mysliwiec",
      "channel": "ngAtlanta",
      "url": "https://www.youtube.com/watch?v=UtbUCzdJ7b4",
      "duration": "22:57"
    },
    {
      "title": "Kamil Myśliwiec — Revealing framework fundamentals: NestJS behind the curtain",
      "channel": "HolyJS",
      "url": "https://www.youtube.com/watch?v=jo-1EUxMmxc",
      "duration": "59:27"
    }
  ],
  interviewQuestion: {
    question: "How do NestJS dependency injection and lifecycle hooks work, and what are the trade-offs of using request-scoped versus default singleton providers?",
    tips: `- Explica primeiro o padrão: por padrão, tudo no NestJS é **Singleton**. A instância da classe é criada uma vez só na inicialização da aplicação e reaproveitada em todas as requisições, o que garante máxima performance e baixo consumo de memória.
- Se você mudar o scope pra \`Scope.REQUEST\`, o Nest cria uma nova instância de toda a árvore de injeção a cada requisição HTTP que chega. Isso destrói a performance se usado sem cuidado (pressão absurda no Garbage Collector do V8).
- Quando precisaria de Request Scope? Praticamente só pra casos como multi-tenancy dinâmico onde você precisa injetar o tenant ou credencial isolada por request. Se for só pra ler o usuário logado, passa o usuário via parâmetro/decorator na função do serviço e mantém os providers como Singleton.
- Cita os lifecycle hooks principais: \`onModuleInit\`, \`onApplicationBootstrap\`, e o \`onModuleDestroy\`/\`beforeApplicationShutdown\` (essencial pra fechar conexão de banco e filas com graceful shutdown).`,
  },
  followUps: [
    {
      "question": "How does Nest know which dependency to inject into a constructor?",
      "answerOutline": "- TypeScript emits `design:paramtypes` metadata for decorated classes when `emitDecoratorMetadata` and `experimentalDecorators` are enabled, and `reflect-metadata` exposes it at runtime.\n- Nest reads that array, replaces entries that have `@Inject(token)`, and looks up each token in the host module, its imported modules' exports, and global modules.\n- Interfaces and type-only imports are erased, so they cannot be tokens. Without the metadata, Nest warns and injects `undefined`."
    },
    {
      "question": "Why can't an interface be used as an injection token, and what do you use instead?",
      "answerOutline": "- Interfaces do not exist in the compiled JavaScript, so TypeScript emits `Object` for the parameter type.\n- Use a string or `Symbol` token with `@Inject(TOKEN)`, or an abstract class, which exists at runtime and can be injected by type.\n- Symbols avoid collisions between libraries; abstract classes keep the contract and the token together."
    },
    {
      "question": "What is the difference between useClass, useValue, useFactory and useExisting?",
      "answerOutline": "- `useClass`: Nest instantiates the given class for the token, useful to swap implementations.\n- `useValue`: the token resolves to a constant or an existing object, often a mock or configuration.\n- `useFactory`: a function, possibly async, returns the value; `inject` lists the providers passed as its arguments.\n- `useExisting`: an alias, so two tokens resolve to the same provider instance."
    },
    {
      "question": "Is a singleton provider really one instance in the whole application?",
      "answerOutline": "- It is one instance per registration. If two modules list the same class in `providers`, each gets its own instance.\n- To share one instance, provide and export it from one module and import that module, or make the module global.\n- For a database client, duplicate instances mean duplicate connection pools."
    },
    {
      "question": "What does it mean that request scope bubbles up?",
      "answerOutline": "- A provider that depends on a request-scoped provider becomes request-scoped, and so do its consumers, up to the controller.\n- Dependencies of the request-scoped provider do not change scope.\n- In the lab, a singleton service that injected a request-scoped provider got a new instance on every request, while a singleton repository it used kept the same instance."
    },
    {
      "question": "What is the difference between REQUEST and TRANSIENT scope?",
      "answerOutline": "- `REQUEST`: one instance per incoming request, shared within that request's DI sub-tree, and it bubbles up.\n- `TRANSIENT`: one instance per consumer, and it does not make the consumer transient.\n- A transient injected into a request-scoped consumer is new for each new consumer instance, so it is also new per request in that case."
    },
    {
      "question": "Why avoid request-scoped providers, and what do you use instead?",
      "answerOutline": "- They add per-request instantiation and garbage collection for the provider and everything that became request-scoped through bubbling, they get no lifecycle hooks, and they tie code to a request.\n- Pass request data as method parameters, for example the user from a parameter decorator.\n- For data needed deep in the call stack, use `AsyncLocalStorage` or nestjs-cls, which keep providers as singletons."
    },
    {
      "question": "What are durable providers?",
      "answerOutline": "- They let requests that share an attribute, such as a tenant id, reuse one DI sub-tree instead of creating one per request.\n- You register a `ContextIdStrategy` with `ContextIdFactory.apply` and mark request-scoped providers with `durable: true`.\n- In the lab, the durable flag alone did nothing without a strategy; with a tenant strategy, requests of the same tenant reused the same instance. A durable provider that injects `REQUEST` receives the strategy payload."
    },
    {
      "question": "How do you resolve a circular dependency, and why is it a problem?",
      "answerOutline": "- Use `forwardRef(() => X)` with `@Inject` on both sides for providers, and on both module imports for modules.\n- Type the parameter as `WrapperType<T>` to avoid `ReferenceError: Cannot access before initialization` from decorator metadata.\n- Cycles hide tangled responsibilities and have quirks, such as placeholder instances and no `#private` fields, so prefer extracting a shared provider, inverting a dependency, or using events."
    },
    {
      "question": "In which order do lifecycle hooks run?",
      "answerOutline": "- Startup: `onModuleInit` for all modules, then `onApplicationBootstrap`, before listening. Imported modules run before the root module, and Nest awaits async hooks.\n- Shutdown: `onModuleDestroy`, `beforeApplicationShutdown`, connections close, then `onApplicationShutdown`.\n- In NestJS 12, hooks inside a module run by hierarchy level, dependencies first, and in reverse on shutdown."
    },
    {
      "question": "Do shutdown hooks run on SIGTERM by default?",
      "answerOutline": "- No. Call `app.enableShutdownHooks()` in `main.ts`. Without it, `SIGTERM` ends the process and no destroy hook runs.\n- `app.close()` always runs the shutdown hooks, which is why tests that close the app see them.\n- After the hooks, Nest re-sends the signal so the process exits; `app.close()` itself does not exit the process."
    },
    {
      "question": "How would you shut down a NestJS app with BullMQ workers gracefully?",
      "answerOutline": "- Enable shutdown hooks so `SIGTERM` starts the sequence.\n- `@nestjs/bullmq` closes its workers in `onModuleDestroy`, and `worker.close()` waits for active jobs; queues close in `onApplicationShutdown`.\n- Close database connections at the end, keep jobs bounded because `worker.close()` has no timeout in TypeScript, and make sure the platform's grace period is long enough."
    },
    {
      "question": "Which providers do not receive lifecycle hooks?",
      "answerOutline": "- Request-scoped providers, and providers that became request-scoped through their dependencies.\n- They are created per request and garbage-collected after the response, so they are not tied to the application lifecycle.\n- A singleton that starts injecting a request-scoped provider silently loses its hooks."
    },
    {
      "question": "How do you debug \"Nest can't resolve dependencies of the X\"?",
      "answerOutline": "- Read the index and token in the message, then check that the provider is registered in the module, or exported by an imported module.\n- If the token name is missing and the message says the argument appears undefined, suspect an interface, `import type`, or a circular file import.\n- Use `NEST_DEBUG=1` to log dependency resolution."
    },
    {
      "question": "How do you replace a provider in tests?",
      "answerOutline": "- Build the module with `Test.createTestingModule({...})`, call `.overrideProvider(Token).useValue(fake)`, then `compile()`.\n- For a single class, constructor injection also allows `new Service(fake)` without the container.\n- Request-scoped providers need `resolve()` with a context id, and tests should close the module so shutdown hooks run."
    },
    {
      "question": "What is the difference between forRoot, register and forFeature?",
      "answerOutline": "- `register()` configures a dynamic module for the calling module; `forRoot()` configures it once for the application; `forFeature()` adjusts the root configuration for one module.\n- The async variants build options through DI, usually with `ConfigService`.\n- `ConfigurableModuleBuilder` generates these methods and the options token."
    },
    {
      "question": "How do you deploy without 502s during a rolling update?",
      "answerOutline": "- On Kubernetes, container shutdown and the update of Service endpoints happen in parallel, so new requests can still reach a terminating Pod after `SIGTERM`.\n- Fail readiness first and keep serving for a few seconds, or add a short `preStop` sleep, which delays `SIGTERM` itself. Then stop accepting connections, drain in-flight requests and close remaining resources.\n- In Nest, enable shutdown hooks. A singleton can set a readiness flag in `beforeApplicationShutdown()` and wait, or `@nestjs/terminus` can return 503 and wait with `gracefulShutdownTimeoutMs`.\n- Set `terminationGracePeriodSeconds` (30 by default) long enough for the initial wait plus draining. Use readiness probes for new Pods too, so the Deployment sends them traffic only when they can serve."
    }
  ],
  exercise: `## Exercise: Prove scopes, overrides and shutdown hooks in a small Nest app

Create a NestJS project with the CLI and run each part, logging constructor calls with incrementing ids.

### Part 1: Scopes
1. Create \`RequestScoped\` with \`Scope.REQUEST\`, a singleton \`Service\` that injects it, a singleton \`Repo\`, and a controller that injects \`Service\`.
2. Send three requests and record the instance ids. Confirm that the controller, \`Service\` and \`RequestScoped\` change per request and \`Repo\` does not.
3. Create a \`TRANSIENT\` logger and inject it into two singleton consumers and into the controller. Confirm one instance per singleton consumer, and a new instance per request in the request-scoped controller.

### Part 2: Modules and providers
1. Register the same provider class in two feature modules and log how many instances are created. Then move it to a shared module that exports it and compare.
2. Create a \`useFactory\` provider with \`inject\`, a \`useExisting\` alias, and an \`@Optional()\` dependency that is missing. Log the results.
3. Create two services that depend on each other and resolve them with \`forwardRef\` and \`WrapperType\`.

### Part 3: Lifecycle and shutdown
1. Add providers that log every lifecycle hook, including a fake worker that waits 100 ms in \`beforeApplicationShutdown\`.
2. Start the app without \`enableShutdownHooks()\` and send \`SIGTERM\`. Record which hooks run.
3. Repeat with \`enableShutdownHooks()\` and record the order and the signal argument.
4. Call \`app.close()\` and compare.

### Part 4: Testing
1. Write a test with \`Test.createTestingModule\` that overrides a provider with a fake and asserts that the fake was called.

### What "done" looks like
- The app builds with \`tsc\` and the metadata is emitted.
- You have logs that show scope bubbling, transient instances per consumer, and the hook order on startup and shutdown.
- You can explain out loud why \`SIGTERM\` did nothing without \`enableShutdownHooks()\`, and why request-scoped providers get no hooks.`,
  checklist: [
    {
      "id": "c1",
      "label": "Explain how Nest resolves constructor dependencies from decorator metadata, tokens and the module graph"
    },
    {
      "id": "c2",
      "label": "Use custom providers and tokens for interfaces, and explain module encapsulation, exports, global and dynamic modules"
    },
    {
      "id": "c3",
      "label": "Explain DEFAULT, REQUEST and TRANSIENT scopes, scope bubbling, and the cost of request scope"
    },
    {
      "id": "c4",
      "label": "Choose parameters or AsyncLocalStorage instead of request scope for request data, and explain durable providers"
    },
    {
      "id": "c5",
      "label": "Resolve circular dependencies with forwardRef and explain why they are a design smell"
    },
    {
      "id": "c6",
      "label": "List the lifecycle hooks in order, explain enableShutdownHooks and SIGTERM, and connect them to graceful shutdown of BullMQ workers and DB connections"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q4 and connect it to your NestJS projects without inventing details"
    }
  ],
  sourceQuestion: 4,
};
