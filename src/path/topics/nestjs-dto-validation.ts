import type { PathTopic } from "../types";

export const topic: PathTopic = {
  id: "nestjs-dto-validation",
  moduleId: "node-nestjs",
  title: "DTO validation and ValidationPipe",
  summary: "Runtime-validate DTOs; whitelist unexpected fields; never pass raw bodies to the ORM.",
  status: "researched",
  reading: `## 1. Why TypeScript types are not validation

The interview question asks two things: how incoming request data is validated and transformed in NestJS, and how you stop clients from passing unexpected fields into the application. Both answers start from one fact about TypeScript: **its types do not exist at runtime**.

The TypeScript handbook puts it this way in its section on erased types: "Most TypeScript-specific code gets erased away", and "Type annotations never change the runtime behavior of your program." When \`tsc\` (or SWC, or esbuild) compiles your code, every type annotation, interface and type alias disappears. What runs in Node.js is plain JavaScript, and plain JavaScript has no idea that a property was declared as \`string\`.

That matters because an HTTP request body is just bytes. Express or Fastify parses the JSON and hands Nest a plain object. Nothing compares that object with the type you wrote on the controller parameter:

\`\`\`ts
interface CreateUserDto {
  email: string;
  name: string;
}

@Post('users')
create(@Body() dto: CreateUserDto) {
  // dto.email can be a number, missing, or anything else.
  // dto can also contain fields that CreateUserDto never declared.
  return this.usersService.create(dto);
}
\`\`\`

In a local NestJS 12.8.0 app with no validation pipe, sending \`{ "email": 42, "name": "", "role": "admin" }\` to a handler typed this way returned **201**, and the handler received exactly that object: \`email\` was the number 42, \`name\` was empty, and \`role\` was there even though no type mentioned it. TypeScript compiled the code without complaint, because from its point of view the caller is the framework, and the framework does not check types either.

So a type annotation is a **compile-time promise between developers**. Validation is a **runtime check on untrusted data**. The two are complementary, but one never replaces the other.

### Why a class, not an interface

Nest's \`ValidationPipe\` needs to know which rules apply to a parameter. It gets that from the parameter's **metatype**, which Nest reads from the \`design:paramtypes\` metadata that TypeScript emits when \`emitDecoratorMetadata\` is enabled. Only things that exist at runtime can appear in that metadata:

- A **class** exists at runtime, so the metatype is the class itself, and the decorators placed on its properties (\`@IsEmail()\`, \`@IsString()\`) are stored by \`class-validator\` under that class.
- An **interface** is erased, so the metatype falls back to \`Object\`. The pipes chapter of the Nest docs warns: "TypeScript interfaces disappear during transpilation. If a method parameter's type is declared as an interface instead of a class, the \`metatype\` value is \`Object\`."
- A **type alias**, a **union**, or a **generic** is erased too.

\`ValidationPipe\` deliberately skips parameters whose metatype is \`String\`, \`Boolean\`, \`Number\`, \`BigInt\`, \`Array\`, \`Object\`, \`Buffer\` or \`Date\`. That is why an interface-typed body is never validated. Measured with a global \`ValidationPipe\` configured with \`whitelist\`, \`forbidNonWhitelisted\` and \`transform\`:

| Parameter type | Body sent | Result |
|---|---|---|
| \`@Body() dto: CreateThing\` where \`CreateThing\` is an interface | \`{ "name": 123, "role": "admin" }\` | 201, handler received \`{ "name": 123, "role": "admin" }\` |
| \`@Body() dto: CreateUserDto\` where \`CreateUserDto\` is a class | \`{ "email": "nope", "name": "Ana" }\` | 400, \`["email must be an email"]\` |

There are two related traps:

- **Type-only imports.** \`import type { CreateUserDto } from './create-user.dto'\` is erased completely. The emitted JavaScript has no reference to the class, so the metadata cannot point to it. The validation chapter says: "Don't import DTOs with a type-only import, because type-only imports are erased at runtime."
- **Intersection types.** In the lab, changing a parameter from \`@Body() dto: CreateNoteDto\` to \`@Body() dto: CreateNoteDto & Record<string, unknown>\` silently turned validation off, and extra fields such as \`ownerId\` reached the handler even with \`whitelist: true\`. An intersection has no single runtime class.

This is also why DTOs in Nest are classes with decorators: the class is the runtime anchor for both the type and the rules.

---

## 2. DTOs and the \`ValidationPipe\` pipeline

### What a DTO is

A **Data Transfer Object** describes the shape of data crossing a boundary, here the HTTP boundary. In NestJS a request DTO is a class whose properties carry decorators from \`class-validator\`:

\`\`\`ts
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;
}
\`\`\`

The decorators do not validate anything by themselves. Each one registers metadata (which constraint, which options, which message) in \`class-validator\`'s global metadata storage, keyed by the class and the property name. The check happens later, when something calls \`validate()\`.

### Where the pipe runs

Pipes run **after guards and before the route handler**, once per handler parameter. The topic *NestJS request pipeline* (Q19) walks through the whole order of middleware, guards, interceptors, pipes, the handler and exception filters; this chapter only needs the fact that a pipe receives each argument and returns the value the handler will get, or throws.

A pipe implements \`PipeTransform\`:

\`\`\`ts
transform(value: unknown, metadata: ArgumentMetadata): unknown;
\`\`\`

\`metadata\` has three fields: \`type\` (\`'body'\`, \`'query'\`, \`'param'\`, \`'custom'\` and others), \`metatype\` (the declared type of the parameter) and \`data\` (the property name passed to the decorator, such as \`'id'\` in \`@Param('id')\`).

### Registering it

The usual setup is one global pipe, so that no endpoint is forgotten:

\`\`\`ts
// main.ts
const app = await NestFactory.create(AppModule);
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
\`\`\`

A pipe created with \`new\` outside the DI container is fine here because it has no dependencies. If a pipe needs injected providers, register it with the \`APP_PIPE\` token instead, as described in the request pipeline topic. Pipes can also be bound to a controller, a handler or a single parameter with \`@UsePipes()\` or \`@Body(new ValidationPipe(...))\`, which is useful when one route needs different options, for example different validation groups (chapter 8).

### What the pipe does, step by step

Reading the \`ValidationPipe\` source in \`@nestjs/common\` 12.8.0, the \`transform\` method does the following for each parameter:

1. **Decide whether to validate.** If there is no metatype, or the metatype is one of the primitive constructors listed in chapter 1, the pipe does not run \`class-validator\`. With \`transform: true\` it may still convert a primitive path or query parameter (chapter 4). Custom parameter decorators are skipped unless \`validateCustomDecorators: true\` (chapter 6).
2. **Replace a missing value.** If the value is \`null\` or \`undefined\` and the metatype is a class, the pipe validates an empty object \`{}\` instead, so required properties produce errors instead of being skipped. Measured: a POST with no body returned 400 with \`["email must be an email", "name must be shorter than or equal to 80 characters", "name should not be empty", "name must be a string"]\`.
3. **Strip prototype pollution keys.** \`stripProtoKeys\` walks the value and deletes \`__proto__\`, \`prototype\` and \`constructor\` keys recursively.
4. **Turn the plain object into a class instance** with \`plainToInstance(metatype, value, transformOptions)\` from \`class-transformer\`. This step is necessary because, as the \`class-validator\` README says, "the validated object has to be instantiated using \`new Class()\` syntax" for decorators to be found through the prototype chain. It is also where \`@Type()\` converts nested objects into their classes (chapter 5) and where \`@Transform()\` runs.
5. **Validate the instance** with \`classValidator.validate(entity, options)\`, which reads the decorator metadata and runs every constraint, including asynchronous ones.
6. **Throw or return.** If there are errors, the pipe calls the \`exceptionFactory\`, which by default returns a \`BadRequestException\` (chapter 7). If there are none, it returns either the class instance (\`transform: true\`) or a plain object.

One detail of step 6 surprises people: even with \`transform: false\`, the handler does not always receive the original object. The source returns \`classToPlain(entity)\` when the validator options contain more than the default \`forbidUnknownValues\` entry, for example when \`whitelist\` is set. That is how \`whitelist\` can strip properties even without \`transform\`. In the lab, with only \`whitelist: true\`, a body with an extra \`role\` reached the handler without \`role\`, and the object was still a plain object, not an instance (\`dto instanceof CreateUserDto\` was \`false\`). With \`transform: true\`, it was an instance.

### \`class-validator\` and \`class-transformer\` are optional peers

\`@nestjs/common\` lists both packages as optional peer dependencies (\`class-validator >= 0.13.2\`, \`class-transformer >= 0.4.1\`). They are loaded lazily, only when a validation pipe is created. The versions used throughout this course are **NestJS 12.8.0**, **class-validator 0.15.1** and **class-transformer 0.5.1**.

---
## 3. Unexpected fields: \`whitelist\`, \`forbidNonWhitelisted\` and mass assignment

### The vulnerability: mass assignment

The OWASP Mass Assignment Cheat Sheet defines the problem: frameworks "automatically bind HTTP request parameters into program code variables or objects", and attackers "can sometimes use this methodology to create new parameters that the developer never intended". The classic example is a registration form that binds to a \`User\` object with an \`isAdmin\` field: adding \`isAdmin=true\` to the request makes the new user an administrator. OWASP notes that mass assignment "is exploitable when attacker-controlled input can initialize or update fields that the caller is not authorized to change, such as a role or account owner", and that field names "may be guessed or discovered; source-code access is not required".

The cheat sheet's general solution is architectural: "create Data Transfer Objects and avoid binding input directly to domain objects. Only the fields that are meant to be editable by the user are included in the DTO." It also recommends allow lists over block lists, because "a new or overlooked sensitive field remains bindable", and adds that "DTOs and field allowlists restrict writable properties; they do not replace authorization for the requested object and operation."

In a NestJS + Prisma codebase, the dangerous pattern looks like this:

\`\`\`ts
@Post('notes')
create(@Body() dto: CreateNoteDto, @CurrentUser() user: AuthUser) {
  return this.prisma.note.create({ data: { ...dto, ownerId: user.id } });
}
\`\`\`

If \`dto\` still contains whatever the client sent, a client can add \`ownerId\`, \`isAdmin\`, \`pinned\` or any other column of the model.

### What \`whitelist\` does

\`whitelist: true\` tells \`class-validator\` to remove every property that has **no validation decorator**. In the source of \`class-validator\` 0.15.1, the \`whitelist\` method collects the object's keys that have no metadata and either deletes them or, if \`forbidNonWhitelisted\` is set, adds an error \`property <name> should not exist\` for each. The whitelist is therefore defined by the decorators, not by the TypeScript property declarations. A property declared on the class but left without any decorator is treated as non-whitelisted. If you need to keep such a property without validating it, \`class-validator\` provides \`@Allow()\`.

### What \`forbidNonWhitelisted\` does

\`forbidNonWhitelisted: true\` changes stripping into rejection. It only works **together with** \`whitelist: true\`. The \`ValidationPipe\` constructor checks this and logs a warning: "The \\"forbidNonWhitelisted\\" option has no effect without \\"whitelist: true\\", so properties without a validation decorator are accepted."

### Measured behavior

The lab posted \`{ "email": "ana@example.com", "name": "Ana", "role": "admin" }\` to a DTO that declares only \`email\`, \`name\` and a few optional fields:

| Pipe configuration | Status | What the handler received |
|---|---|---|
| no pipe | 201 | \`role: "admin"\` present |
| \`new ValidationPipe()\` (defaults) | 201 | \`role: "admin"\` present |
| \`{ whitelist: true }\` | 201 | \`role\` removed |
| \`{ forbidNonWhitelisted: true }\` alone | 201 | \`role: "admin"\` present |
| \`{ whitelist: true, forbidNonWhitelisted: true }\` | 400 | \`["property role should not exist"]\` |

Two lessons: the default \`ValidationPipe\` validates declared fields but **does not remove undeclared ones**, and \`forbidNonWhitelisted\` alone does nothing.

### Mass assignment, measured

A second lab endpoint created a note. The unsafe version spread the body into an in-memory table that stands in for the ORM: \`{ id, ownerId: 'user-from-token', pinned: false, ...dto }\`. The safe version copied only \`content\` and set \`ownerId\` from the authenticated user. The request was \`{ "content": "hello", "ownerId": "victim", "isAdmin": true, "pinned": true }\`, and \`pinned\` was declared on the DTO class but had no validation decorator.

| Pipe configuration | Unsafe spread of \`dto\` | Mapped fields only |
|---|---|---|
| no pipe | \`ownerId: "victim"\`, \`isAdmin: true\`, \`pinned: true\` | \`ownerId: "user-from-token"\`, \`pinned: false\` |
| default \`ValidationPipe()\` | \`ownerId: "victim"\`, \`isAdmin: true\`, \`pinned: true\` | \`ownerId: "user-from-token"\`, \`pinned: false\` |
| \`whitelist: true\` | \`ownerId: "user-from-token"\`, \`pinned: false\` | \`ownerId: "user-from-token"\`, \`pinned: false\` |
| \`whitelist\` + \`forbidNonWhitelisted\` | 400, \`["property pinned should not exist", "property ownerId should not exist", "property isAdmin should not exist"]\` | same 400 |

The order of the spread matters. Because \`...dto\` comes **after** \`ownerId: 'user-from-token'\`, the client's \`ownerId\` wins. Writing the trusted value last would protect \`ownerId\`, but not other columns the client might set, such as \`pinned\`.

### Strip or reject?

Both options close the hole. The trade-off:

- **\`whitelist: true\`** is forgiving. Old clients that send extra fields keep working, and the extra fields never reach the handler. The downside is silence: a client that misspells \`nmae\` gets a confusing "name should not be empty" or, for optional fields, no error at all, and nobody notices that a field was dropped.
- **\`whitelist: true, forbidNonWhitelisted: true\`** is strict. Clients learn immediately that they sent something unexpected, which helps during development and makes probing visible. The downside is that adding a field to a client before the server accepts it breaks requests, and public APIs with many independent clients may prefer tolerance.

For internal APIs and for endpoints that write data, rejecting is usually the better default. Whichever you choose, **do not rely on the pipe alone**: map the DTO to the fields you intend to write, and take ownership, tenant and role from the authenticated context (chapter 9).

### Prototype pollution keys

JSON such as \`{ "__proto__": { "polluted": true } }\` is a related attack on object merging. \`ValidationPipe\` removes \`__proto__\`, \`prototype\` and \`constructor\` keys before transforming, and \`JSON.parse\` itself creates \`__proto__\` as an own property rather than changing the prototype. In the lab, bodies containing \`__proto__\` or \`constructor.prototype\` were accepted as normal requests, the extra keys were gone, and \`({}).polluted\` stayed \`undefined\`. This is defense in depth, not a reason to skip whitelist.

---

## 4. Transformation: \`transform\`, \`@Type\`, \`@Transform\` and implicit conversion

Validation and transformation are different jobs. **Validation** answers "is this value acceptable?". **Transformation** changes the value: converting \`"5"\` to \`5\`, trimming a string, turning a nested plain object into a class instance. A pipe can do either or both, and transforming a value does not prove it is valid.

### \`transform: true\`

By default, \`ValidationPipe\` validates a class instance internally but returns a plain object to the handler (or the original value, see chapter 2). With \`transform: true\`, the handler receives the **class instance** produced by \`plainToInstance\`, after transformations. Measured: with \`transform: true\`, \`dto instanceof CreateUserDto\` was \`true\`.

\`transform: true\` also enables conversion of **primitive** path and query parameters based on their declared TypeScript type. The source only does this for \`param\` and \`query\` arguments that name a single property (\`metadata.data\` is set), and only for \`Boolean\`, \`Number\` and \`String\`. For booleans the rule is strict in one direction: "Any falsy value but \`undefined\` will be parsed to \`false\`", implemented as \`value === true || value === 'true'\`. So \`@Query('sort') sort: boolean\` with \`transform: true\` turns \`"true"\` into \`true\` and anything else, including \`"false"\`, into \`false\`. Numbers use the unary plus, so a non-numeric string becomes \`NaN\`, which is why \`ParseIntPipe\` is usually a better choice for a primitive id.

### Query strings are always strings

Path parameters and query parameters arrive as strings (or arrays of strings). A query DTO therefore needs explicit conversion for numbers:

\`\`\`ts
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
\`\`\`

\`@Type(() => Number)\` tells \`class-transformer\` to convert the property before validation. Without it, \`?limit=5\` fails \`@IsInt()\` because \`"5"\` is a string. With it, \`?limit=abc\` becomes \`NaN\`, and \`@IsInt()\` rejects it: measured, the response was 400 with \`["limit must not be greater than 100", "limit must not be less than 1", "limit must be an integer number"]\`.

### The boolean trap: \`enableImplicitConversion\`

\`transformOptions\` is passed to \`plainToInstance\`. One of its options, \`enableImplicitConversion\`, makes \`class-transformer\` convert each property to the type TypeScript emitted in \`design:type\` metadata. The \`class-transformer\` README warns: "If you use class-validator together with class-transformer you propably DON'T want to enable this function."

The reason is in the \`class-transformer\` source. For a \`Boolean\` target it runs \`Boolean(value)\`, and \`Boolean("false")\` is \`true\`, because any non-empty string is truthy. Measured with \`transform: true\` and \`transformOptions: { enableImplicitConversion: true }\`:

| Request | Result |
|---|---|
| body \`{ ..., "newsletter": "false" }\` into \`@IsBoolean() newsletter?: boolean\` | 201, handler received \`newsletter: true\` |
| body \`{ ..., "newsletter": "no" }\` | 201, handler received \`newsletter: true\` |
| query \`?active=false\` into \`@IsBoolean() active?: boolean\` | 200, handler received \`active: true\` |
| query \`?limit=5\` into \`@IsInt() limit?: number\` | 200, \`limit: 5\` (number) |
| body \`"newsletter": "false"\`, **without** implicit conversion | 400, \`["newsletter must be a boolean value"]\` |

Without implicit conversion, the string \`"false"\` is rejected by \`@IsBoolean()\`, which is the safe outcome: the client learns it sent the wrong type. With implicit conversion, the wrong type is silently turned into the opposite value.

The explicit alternative is a \`@Transform()\` that understands the strings you accept:

\`\`\`ts
@IsOptional()
@Transform(({ value }) =>
  value === 'true' ? true : value === 'false' ? false : value,
)
@IsBoolean()
active?: boolean;
\`\`\`

Measured: \`?activeExplicit=false\` reached the handler as the boolean \`false\`, and any other string would stay a string and fail \`@IsBoolean()\`. \`@Transform()\` receives the **original** plain value, which is useful when you want to normalize before checking.

### \`@Transform()\` for normalization

Normalization is a good use of transformation, as long as it does not hide invalid input. Examples from a real codebase are in chapter 15: trimming strings, and lowercasing emails so that uniqueness checks compare the same form. Keep transformations total and predictable: if the value is not a string, return it unchanged so that \`@IsString()\` can reject it, instead of calling a string method on it and throwing a 500.

### Transforming is not validating

A conversion can succeed and still produce a value that breaks the rules, and a conversion can "succeed" by producing a misleading value, as \`Boolean("false")\` does. The OWASP Input Validation Cheat Sheet makes the general point: "Converting text to an integer only establishes a type: it does not establish an acceptable quantity." Always put the validation decorators after the conversion, and prefer conversions that fail loudly on unexpected input.

---
## 5. Nested objects, arrays, optional and nullable fields

### Nested objects need \`@ValidateNested()\` and \`@Type()\`

A nested object arrives as a plain object. \`@ValidateNested()\` tells \`class-validator\` to validate it with the rules of its class, but \`class-validator\` finds those rules through the nested value's constructor. The README says: "nested object must be an instance of a class, otherwise \`@ValidateNested\` won't know what class is target of validation." \`class-transformer\` has the same limitation for nested objects and solves it with \`@Type(() => AddressDto)\`, because "Typescript does not have good reflection abilities yet".

So a nested property needs both decorators:

\`\`\`ts
export class AddressDto {
  @IsString() @IsNotEmpty() street: string;
  @IsString() @IsNotEmpty() city: string;
}

export class CreateUserDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressDto)
  address?: AddressDto;
}
\`\`\`

The lab compared a nested property with \`@Type()\` and one without it, sending \`{ "street": "Rua A", "city": "" }\`:

| Pipe configuration | Nested **with** \`@Type()\` | Nested **without** \`@Type()\` |
|---|---|---|
| default \`ValidationPipe()\` | 400, \`["address.city should not be empty"]\` | **201**, invalid nested object accepted as is |
| \`whitelist: true\` | 400 | **201**, nested object replaced by \`{}\` |
| \`whitelist\` + \`forbidNonWhitelisted\` | 400 | 400, \`["addressNoType.property street should not exist", "addressNoType.property city should not exist"]\` |

Without \`@Type()\`, the nested value stays a plain object whose constructor is \`Object\`, which has no validation metadata. With the default pipe, nothing is checked. With \`whitelist\`, every key of that plain object counts as non-whitelisted and is **deleted**, so the handler receives an empty object and no error. With \`forbidNonWhitelisted\`, the request is rejected, but with a message that says the legitimate fields "should not exist", which is confusing to debug. The mechanism is visible in the \`class-validator\` source: nested validation calls \`execute(value, ...)\` on the nested value, and whitelisting uses the metadata of \`value.constructor\`.

Other nested results from the lab, with \`@Type()\`: an extra \`role\` inside the address was rejected with \`["address.property role should not exist"]\`, so whitelist and forbid apply at every level once the nested value is an instance; and a string instead of an object was rejected with \`["nested property address must be either object or array"]\`.

### Arrays

For arrays of primitives, add \`each: true\` to the element decorators:

\`\`\`ts
@IsOptional()
@IsArray()
@IsString({ each: true })
@MaxLength(30, { each: true })
@ArrayMaxSize(20)
tags?: string[];
\`\`\`

Without \`each: true\`, \`@IsString()\` checks whether the array itself is a string, which fails for every array. Measured: \`tags: [1, 2]\` was rejected with \`["each value in tags must be a string"]\`, and \`tags: "abc"\` with \`["tags must be an array"]\`.

For arrays of objects, combine \`@ValidateNested({ each: true })\` with \`@Type(() => ItemDto)\`:

\`\`\`ts
@IsOptional()
@IsArray()
@ArrayMaxSize(5)
@ValidateNested({ each: true })
@Type(() => AddressDto)
addresses?: AddressDto[];
\`\`\`

Measured: six valid addresses were rejected with \`["addresses must contain no more than 5 elements"]\`.

**A body that is itself an array is not validated by \`ValidationPipe\`.** TypeScript emits \`Array\` as the metatype of a parameter typed \`CreateUserDto[]\`, and the pipe skips \`Array\`. Measured with \`whitelist\`, \`forbidNonWhitelisted\` and \`transform\`: posting \`[{ "email": "bad" }]\` and \`[{ ..., "role": "admin" }]\` to \`@Body() dtos: CreateUserDto[]\` both returned 201. The docs give two solutions: wrap the array in a DTO class with a property, or use \`@Body(new ParseArrayPipe({ items: CreateUserDto }))\`. \`ParseArrayPipe\` validates each element and, by default, stops at the first invalid one.

### Optional versus nullable

\`@IsOptional()\` is a conditional validation: it skips the other validators of the property when the value is missing. Its implementation in \`class-validator\` is a condition \`(object, value) => object[propertyName] !== null && object[propertyName] !== undefined\`. So **\`null\` counts as missing**, and a \`null\` passes without any other check.

The validation chapter warns about exactly this: "\`@IsOptional()\` skips a property's other validators when its value is \`null\`, not only when it's \`undefined\`. A body such as \`{ "title": null }\` passes validation, and the \`null\` can reach your database." For a property that may be omitted but must not be \`null\`, it recommends \`@ValidateIf((_, value) => value !== undefined)\` together with the other validators.

Measured with \`title\` decorated with \`@IsOptional() @IsString() @IsNotEmpty()\`, and \`subtitle\` decorated with \`@ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty()\`:

| Body | Result |
|---|---|
| \`{ "title": null }\` | **201**, handler received \`title: null\` |
| \`{ "subtitle": null }\` | 400, \`["subtitle should not be empty", "subtitle must be a string"]\` |
| \`{ "title": "" }\` | 400, \`["title should not be empty"]\` |
| \`{}\` | 201 |

When \`null\` is a meaningful value, for example "clear this field" in a PATCH, \`null\` should be accepted on purpose. The Memora \`UpdateProfileDto\` does this for \`customInstructions\`: it transforms an empty string to \`null\`, then uses \`@ValidateIf((_, value) => value !== null && value !== undefined)\` before \`@IsString()\`, so \`null\` is allowed explicitly and other invalid values are still rejected (chapter 15).

\`PartialType()\` has the same behavior, because it adds \`@IsOptional()\` to each property. The docs say: "Like \`@IsOptional()\`, \`PartialType()\` skips validation for \`null\` as well as \`undefined\`. To validate \`null\` and skip only \`undefined\`, pass \`{ skipNullProperties: false }\` as the second argument." Measured with \`plainToInstance\` and \`validate\`: \`{ name: null }\` produced no errors with \`PartialType(CreateUserDto)\`, and three errors with \`PartialType(CreateUserDto, { skipNullProperties: false })\`.

### Mapped types

\`PartialType()\`, \`PickType()\`, \`OmitType()\` and \`IntersectionType()\` derive DTO classes from other DTO classes, copying the validation metadata, so an update DTO does not repeat every decorator:

\`\`\`ts
import { PartialType, PickType, OmitType } from '@nestjs/mapped-types';

export class UpdateUserDto extends PartialType(CreateUserDto) {}
export class UpdateUserEmailDto extends PickType(CreateUserDto, ['email'] as const) {}
export class CreateUserWithoutEmailDto extends OmitType(CreateUserDto, ['email'] as const) {}
\`\`\`

The docs warn that \`@nestjs/swagger\` and \`@nestjs/graphql\` export their own versions of these helpers, and that mixing them "can cause undocumented side effects". If the project uses Swagger, import the mapped types from \`@nestjs/swagger\`. Book Finder, one of your public NestJS projects, derives \`UpdateUserDto\` from \`CreateUserDto\` with \`PartialType\` from \`@nestjs/mapped-types\` (chapter 15).

---

## 6. Validating params, query strings and headers

### Path parameters

A single path parameter can be checked with a dedicated pipe: \`@Param('id', ParseUUIDPipe) id: string\` or \`@Param('id', ParseIntPipe) id: number\`. For several parameters, or for rules beyond parsing, use a DTO class on the whole \`@Param()\` object:

\`\`\`ts
export class FindOneParamsDto {
  @IsUUID()
  id: string;
}

@Get('users/:id')
findOne(@Param() params: FindOneParamsDto) { /* ... */ }
\`\`\`

Measured: \`GET /users/123\` returned 400 with \`["id must be a UUID"]\`.

### Query strings

\`@Query()\` with a DTO class validates the whole query object, which is the natural place for pagination, sorting and filters. Remember that every value is a string, so numbers need \`@Type(() => Number)\` (chapter 4), and that query values can also be arrays when a key is repeated (\`?tag=a&tag=b\`), depending on the query parser. Give every list parameter a maximum, such as \`@Max(100)\` on \`limit\`, so a client cannot ask for a million rows.

### Headers are not piped by default

Nest applies pipes only to some kinds of parameters. In the router source of \`@nestjs/core\` 12.8.0, \`isPipeable\` returns true for body, raw body, query, param, file, files, cookies and signed cookies, and for custom decorators (whose type is a string key). \`HEADERS\` is not in that list. Measured with a global \`ValidationPipe\`:

| Parameter | Header \`x-tenant-id: not-a-uuid\` |
|---|---|
| \`@Headers() h: TenantHeaderDto\` with \`@IsUUID()\` on \`'x-tenant-id'\` | 200, invalid value passed through |
| \`@Headers('x-tenant-id') h: string\` | 200, invalid value passed through |
| custom decorator returning the header string | 200, even with \`validateCustomDecorators: true\` (the metatype is \`String\`) |
| custom decorator returning \`{ 'x-tenant-id': value }\` typed as \`TenantHeaderDto\` | 200 by default; **400** \`["x-tenant-id must be a UUID"]\` with \`validateCustomDecorators: true\` |

So to validate headers with \`class-validator\`, write a custom parameter decorator that returns an object, type it with a DTO class, and enable \`validateCustomDecorators\`. Or validate the header explicitly in a guard or in the handler. NestJS 12 also lets parameter decorators carry a schema (\`@Body({ schema })\`, \`@Query({ schema })\`, \`@Param({ schema })\`), and the docs show a custom decorator with a schema, which is validated by \`StandardSchemaValidationPipe\` only when \`validateCustomDecorators: true\` (chapter 13).

Headers deserve suspicion for another reason. The OWASP Input Validation Cheat Sheet notes that \`Host\`, \`Forwarded\` and \`X-Forwarded-*\` are chosen by the client unless a trusted proxy sets them, so a tenant or identity taken from a header must come from authentication, not from the client's claim.

---
## 7. Error responses: \`exceptionFactory\` and a consistent error shape

When validation fails, the pipe throws the exception returned by its \`exceptionFactory\`. The default factory builds a \`BadRequestException\` whose body is the familiar envelope:

\`\`\`json
{
  "message": ["property role should not exist", "email must be an email", "name should not be empty", "address.city should not be empty"],
  "error": "Bad Request",
  "statusCode": 400
}
\`\`\`

Nested errors are flattened into strings prefixed with the property path, such as \`"address.city should not be empty"\`. The default status is 400, and \`errorHttpStatusCode\` can change it.

### Options that change the error body

Measured with the same invalid body \`{ "email": "nope", "name": "", "role": "admin", "address": { "street": "Rua A", "city": "" } }\`:

| Option | Response |
|---|---|
| default | 400, \`message\` is an array of strings |
| \`errorFormat: 'grouped'\` (new in NestJS 12) | 400, \`message\` is \`{ "role": ["property role should not exist"], "email": ["email must be an email"], "name": ["name should not be empty"], "address.city": ["city should not be empty"] }\` |
| \`stopAtFirstError: true\` | still one message per property here, because each property failed one rule |
| \`disableErrorMessages: true\` | 400, \`{ "message": "Bad Request", "statusCode": 400 }\` |

\`stopAtFirstError\` stops checking a property after its first failing constraint. Measured with \`name: 123\`: the default response listed \`["name must be shorter than or equal to 80 characters", "name must be a string"]\`, and with \`stopAtFirstError: true\` only \`["name must be shorter than or equal to 80 characters"]\`. It reduces noise, but clients then fix errors one at a time.

With \`errorFormat: 'grouped'\` (NestJS 12), \`message\` changes from an array to an object. Any exception filter or client that assumes \`message\` is always an array must handle both, which the option's documentation points out.

### A custom \`exceptionFactory\`

\`exceptionFactory\` receives the array of \`ValidationError\` objects and returns the exception to throw. It is the right place to give validation errors the same shape as every other error in the API. The topic *errors across layers* (Q16) explains why an API should use one error shape everywhere, ideally a standard such as RFC 9457 Problem Details, with a stable machine-readable code, a safe message and a correlation id. The request pipeline topic (Q19) covers how exception filters turn thrown exceptions into responses. The factory and the global filter should agree on the shape:

\`\`\`ts
import { UnprocessableEntityException, ValidationError, ValidationPipe } from '@nestjs/common';

function flatten(errors: ValidationError[], parent = ''): { field: string; messages: string[] }[] {
  return errors.flatMap((e) => {
    const field = parent ? \`\${parent}.\${e.property}\` : e.property;
    const own = e.constraints ? [{ field, messages: Object.values(e.constraints) }] : [];
    return [...own, ...(e.children?.length ? flatten(e.children, field) : [])];
  });
}

new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  exceptionFactory: (errors) =>
    new UnprocessableEntityException({
      type: 'https://example.com/problems/validation',
      title: 'Validation failed',
      status: 422,
      code: 'VALIDATION_FAILED',
      errors: flatten(errors),
    }),
});
\`\`\`

Measured output:

\`\`\`json
{
  "type": "https://example.com/problems/validation",
  "title": "Validation failed",
  "status": 422,
  "errors": [
    { "field": "role", "messages": ["property role should not exist"] },
    { "field": "email", "messages": ["email must be an email"] },
    { "field": "name", "messages": ["name should not be empty"] },
    { "field": "address.city", "messages": ["city should not be empty"] }
  ]
}
\`\`\`

Whether validation failures use 400 or 422 is a convention of the API. What matters is consistency: the same status and shape for every validation error, documented for clients.

### Do not leak submitted values

A \`ValidationError\` can carry the \`value\` that failed and the \`target\` object. \`ValidationPipe\` sets \`validationError.target\` to \`false\` by default, and it removes \`value\` from errors that have children. But leaf errors still carry their \`value\`. Measured with a factory that returned the raw errors, the response included \`"value": "nope"\` for \`email\` and \`"value": "admin"\` for \`role\`. With \`validationError: { value: true, target: true }\`, each error also included the whole request object as \`target\`. If a password or token fails a rule, echoing the submitted value sends it back in the response and possibly into logs. Build the error list from property paths and messages only.

### Limits on error size

NestJS 12 adds \`maxErrorMessagesLength\`, which caps the total length of messages in the default error response (default 1,000,000 characters) and adds a final message saying that errors were left out. It protects against responses that grow faster than the payload when errors are deeply nested. It does not replace limiting the input itself (chapter 11).

---

## 8. Custom validators, asynchronous checks and validation groups

### Custom validators

When no built-in decorator expresses a rule, \`class-validator\` lets you write a constraint class:

\`\`\`ts
import {
  ValidatorConstraint, ValidatorConstraintInterface, ValidationArguments, Validate,
} from 'class-validator';

@ValidatorConstraint({ name: 'isAfterStart', async: false })
export class IsAfterStart implements ValidatorConstraintInterface {
  validate(end: unknown, args: ValidationArguments) {
    const start = (args.object as { start?: unknown }).start;
    return typeof end === 'string' && typeof start === 'string' && end > start;
  }
  defaultMessage() {
    return 'end must be after start';
  }
}

export class BookingDto {
  @IsDateString() start: string;
  @Validate(IsAfterStart) end: string;
}
\`\`\`

A rule that compares two fields, like this one, sits on the border between input validation and business rules. The OWASP Input Validation Cheat Sheet calls these semantic checks, for example "an end date after its start date", and says to keep them alongside structural checks. If the rule depends on stored data or on who is calling, it belongs in the domain or application layer instead (chapter 9).

Custom constraint classes can be injectable through \`useContainer\`, which lets them use providers. That is rarely needed for pure format checks.

### Asynchronous validators and uniqueness

A constraint can return a promise, for example to check whether an email already exists. It is fine as an early, friendly error, but it is **not a guarantee**. Two concurrent requests can both see "email is free" before either inserts. The topics *errors across layers* (Q16) and *GORM vs sqlx, pooling and transactions* (Q2) cover this check-then-act race: in Q2, 8 concurrent inserts of the same email produced one success and 7 failures with \`23505 duplicate key value violates unique constraint\`. The unique index (or unique constraint) in the database is the guarantee. Catch the unique violation, in Prisma the error code \`P2002\`, and translate it into a conflict response, usually 409.

Also remember that \`validateSync\` **ignores asynchronous validators**, so a uniqueness check written as an async constraint silently does nothing when validation runs synchronously, for example in a config \`validate\` function (chapter 12).

### Validation groups

Groups let one class carry different rules for different situations. Each decorator can list \`groups\`, and validation runs only the decorators whose groups match the \`groups\` option. Measured with \`name\` restricted to group \`create\` and \`level\` restricted to group \`admin\`, sending \`{ "name": 5, "level": "x" }\`:

- with no \`groups\` option, both properties were validated: 400, \`["name must be a string", "level must be an integer number"]\`;
- with \`groups: ['create']\`, only \`name\` was validated: 400, \`["name must be a string"]\`.

In NestJS, groups are set on the pipe, so different groups mean different pipe instances, bound per handler or controller. Groups are powerful but easy to get wrong: a decorator that belongs only to a group is skipped when that group is not active, and the \`class-validator\` README notes that validating with a group combination that matches no decorator can trigger the "unknown value" error when \`forbidUnknownValues\` is on. For create versus update, mapped types (chapter 5) are usually clearer than groups.

---
## 9. From DTO to domain: mapping fields, and validation versus business rules

### Never pass the raw body to the ORM

Even with \`whitelist\`, the DTO is an input object, not a persistence object. Passing it straight to the ORM couples the API contract to the database schema and leaves every future column exposed to whatever the pipe lets through. The safe pattern is to map explicitly:

\`\`\`ts
@Post('notes')
create(@Body() dto: CreateNoteDto, @CurrentUser() user: AuthUser) {
  return this.notesService.create({
    content: dto.content,
    ownerId: user.id,        // from the authenticated context
    tenantId: user.tenantId, // from the authenticated context
  });
}
\`\`\`

Rules of thumb:

- Copy only the fields the client is allowed to set.
- Derive identity, ownership, tenant and permissions from the authenticated context, never from the body.
- On updates, distinguish "not sent" from "set to null" (chapter 5), and build the update object field by field, as Memora does (chapter 15).
- Authorization is separate. OWASP says input validation "does not replace authorization", and a valid identifier does not mean the caller may access that record. Authorization in NestJS is usually a guard plus checks in the service, covered by the request pipeline topic (Q19).

### Shape versus invariants

It helps to split checks into layers:

| Layer | Question | Examples | Where |
|---|---|---|---|
| Parsing and size | Is the request small and well formed? | body size limit, JSON syntax | body parser, before pipes |
| Input validation (DTO) | Does the input have the expected shape and format? | types, required fields, lengths, formats, enum values, array sizes, unknown fields | \`ValidationPipe\` or schema pipe |
| Business rules (domain) | Is this operation allowed in the current state? | end after start when it depends on stored data, plan limits, state transitions, uniqueness, permissions | domain entities and application services |

The DTO answers questions that can be decided from the request alone. The domain answers questions that need the current state, the identity of the caller, or invariants that must hold no matter which entry point is used (HTTP, a job, a CLI). If a rule lives only in a DTO, another entry point can bypass it.

### Hexagonal design

In a hexagonal architecture, the controller is an adapter. It validates and translates the request into a command for the application layer, and the domain protects its own invariants. A typical flow:

1. The pipe validates the DTO and strips unknown fields.
2. The controller maps the DTO to a command, adding the authenticated user and tenant.
3. The use case loads aggregates through ports, applies domain rules, and returns domain errors for rule violations.
4. The repository adapter persists the result, and database constraints act as the last line of defense.

This keeps DTOs free of business logic and keeps domain rules testable without HTTP. You work with NestJS in a hexagonal architecture at EDGE Innovation Center (UFAL), so this separation is a natural way to explain where validation stops and domain rules begin.

---

## 10. Response DTOs: not leaking fields

Validation protects what comes in. Serialization protects what goes out. Returning an ORM entity directly can expose password hashes, internal flags or other tenants' data.

### \`ClassSerializerInterceptor\`

\`ClassSerializerInterceptor\` runs \`instanceToPlain()\` on the handler's return value, applying \`class-transformer\` decorators such as \`@Exclude()\` and \`@Expose()\`:

\`\`\`ts
export class UserEntity {
  id: string;
  email: string;

  @Exclude()
  passwordHash: string;

  constructor(partial: Partial<UserEntity>) {
    Object.assign(this, partial);
  }
}
\`\`\`

The decorators apply only to **class instances**. The serialization docs warn: "A plain JavaScript object, such as a row returned by a database driver or a copy made with \`{ ...user }\`, is serialized as it is, so its \`password\` is sent." Measured:

| Handler returns | Response |
|---|---|
| \`new UserEntity({ ..., passwordHash: 'HASH' })\` | \`{ "id": "1", "email": "ana@example.com" }\` |
| plain object \`{ ..., passwordHash: 'HASH' }\` | \`{ "id": "1", "email": "ana@example.com", "passwordHash": "HASH" }\` |
| plain object with \`@SerializeOptions({ type: UserEntity })\` | \`passwordHash\` removed |
| plain object with \`@SerializeOptions({ type: UserResponseDto, excludeExtraneousValues: true })\`, where each field of \`UserResponseDto\` has \`@Expose()\` | only \`id\` and \`email\` |
| manual destructuring \`const { passwordHash, ...safe } = u\` | only \`id\` and \`email\` |

\`@SerializeOptions({ type })\` converts plain objects into the class before serializing. The docs add a warning: a value that is an instance of another class is converted like a plain object, and the decorators of its own class are ignored. To send only declared fields, expose each field with \`@Expose()\` and set \`excludeExtraneousValues: true\`.

An allow list is safer than a deny list here too. \`@Exclude()\` on \`passwordHash\` protects only that field; a new sensitive column added later is exposed by default. A response DTO whose fields are all \`@Expose()\`d, with \`excludeExtraneousValues: true\`, sends only what you listed. Selecting fields in the query (\`select\` in Prisma) or mapping to a response object explicitly is another simple allow list. Book Finder removes \`password\` with \`omit(user, ['password'])\` before returning users, which is a deny list: it works while everyone remembers to call it (chapter 15).

NestJS 12 also adds \`StandardSchemaSerializerInterceptor\`, which shapes responses with a schema. Because \`z.object()\` strips unknown keys, a response schema is an allow list as well.

---

## 11. Size limits and denial of service

Validation runs after the body has been read and parsed. The OWASP Input Validation Cheat Sheet says: "Apply request size limits before buffering or parsing input, and configure parser limits such as maximum nesting depth", because "a schema check after parsing cannot protect a parser that has already exhausted resources."

### Body size

With Express, the JSON body parser limit defaults to \`'100kb'\` (\`body-parser\` README). NestJS 12 uses Express 5 and \`body-parser\` 2. Measured: a JSON body of about 120 KiB returned **413** with \`"request entity too large"\`. The limit can be changed with \`app.useBodyParser('json', { limit: '10kb' })\`; measured, a 20 KiB body was then rejected with 413. Raising the limit for uploads should be a conscious decision: the \`body-parser\` README notes that payloads of 5 MB or more can increase memory usage and response times.

### Arrays and nested structures

A body under 100 KiB can still contain thousands of items. Give every array a maximum with \`@ArrayMaxSize()\` (or \`@ArrayMinSize()\` where needed), and every string a \`@MaxLength()\`. Measured with \`class-validator\`: 20,000 invalid numbers in \`tags\`, which had no \`@ArrayMaxSize()\`, produced a single message, \`"each value in tags must be a string"\`, in about 38 ms, because \`each: true\` reports one message per property. With Zod, the cost is different: an array of 20,000 invalid objects produced **20,000 issues** in about 36 ms, while the same array with \`.max(100)\` produced 1 issue in under 1 ms. A recent advisory, GHSA-mrhx-c7xc-m3w5 (CVE-2023-54404), describes exactly this: Zod before 4.6.6 could exhaust memory by accumulating every issue for each failing element of a large array without a length constraint. The current version is 4.6.7.

Deeply nested JSON is another vector, both for parsing and for recursive validation. Keep payload shapes shallow, and rely on body size limits as the outer bound.

### Regular expressions

Custom patterns can be vulnerable to catastrophic backtracking. OWASP recommends bounding input length before matching and avoiding patterns with excessive backtracking. \`@MaxLength()\` on a field before \`@Matches()\` is a cheap safeguard.

---
## 12. Validation outside HTTP: job payloads and configuration

OWASP lists "trusting internal sources" as a common pitfall: "Validate data from internal APIs, partner feeds, queues, and stored records when it crosses a trust boundary." A NestJS backend has at least two such boundaries besides HTTP.

### BullMQ job payloads

A job payload is written by a producer and read later by a worker, possibly after a deploy that changed the payload shape, and possibly by a different service. \`ValidationPipe\` does not run on queue consumers unless you call validation yourself. A worker can validate with \`plainToInstance\` and \`validateSync\`:

\`\`\`ts
import { plainToInstance } from 'class-transformer';
import { validateSync, IsInt, IsString, Min } from 'class-validator';
import { UnrecoverableError, Job } from 'bullmq';

class PdfJobDto {
  @IsString() documentId: string;
  @IsInt() @Min(1) maxPages: number;
}

function parsePdfJob(data: unknown): PdfJobDto {
  const dto = plainToInstance(PdfJobDto, data);
  const errors = validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length > 0) {
    // retrying will not fix a malformed payload
    throw new UnrecoverableError(
      'invalid job payload: ' + errors.flatMap((e) => Object.values(e.constraints ?? {})).join('; '),
    );
  }
  return dto;
}
\`\`\`

Measured with the same logic (throwing a plain error marked as unrecoverable): \`{ "documentId": "doc-1", "maxPages": 10 }\` was accepted; \`maxPages: "10"\` was rejected with \`maxPages must be an integer number\`; and \`{ "documentId": 5, "maxPages": 10, "tenantId": "other" }\` was rejected with \`property tenantId should not exist; documentId must be a string\`. A malformed payload will fail the same way on every retry, so failing it without retries avoids wasted work. Jobs also carry identity: a worker must not trust a tenant id in the payload more than the producer that was authenticated when the job was created.

At EDGE, you implemented PDF text extraction in a worker thread with time and memory limits inside a BullMQ processor. Limits on the work a job can trigger, such as maximum pages, are the same idea as \`@ArrayMaxSize()\` for HTTP input: validate the payload, then bound the resources it can consume.

### Environment configuration

Configuration is input too. \`@nestjs/config\` can validate environment variables at startup, so a missing \`DATABASE_URL\` stops the boot instead of failing on the first request. In NestJS 12, \`validationSchema\` accepts any Standard Schema library, such as Zod, and Joi is still supported from Joi v18. Environment variables are always strings, so numbers need coercion:

\`\`\`ts
import { z } from 'zod';

ConfigModule.forRoot({
  validationSchema: z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1),
  }),
});
\`\`\`

Measured with this schema: \`{ PORT: "8080", DATABASE_URL: "postgres://localhost/db" }\` became \`{ NODE_ENV: "development", PORT: 8080, DATABASE_URL: "postgres://localhost/db" }\`, and \`{ PORT: "abc" }\` failed with \`PORT: Invalid input: expected number, received NaN\` and \`DATABASE_URL: Invalid input: expected string, received undefined\`.

The alternative is a custom \`validate\` function using \`plainToInstance\` and \`validateSync\` with a decorated class, as shown in the configuration docs. Because \`validateSync\` skips async validators, keep config rules synchronous.

---

## 13. Zod and schema-based validation

### Schema first

With a schema library, the schema is the single source of truth: it validates at runtime, and the TypeScript type is inferred from it. There is no class, no decorator and no reflection metadata, so the problems of interfaces, generics and type-only imports do not arise.

\`\`\`ts
import { z } from 'zod';

export const createUserSchema = z.object({
  email: z.email(),
  name: z.string().min(1).max(80),
  newsletter: z.boolean().optional(),
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
\`\`\`

### NestJS 12: \`StandardSchemaValidationPipe\`

NestJS 12 adds built-in support for the Standard Schema specification, which Zod, Valibot and ArkType implement. A schema is attached to a parameter, and a global \`StandardSchemaValidationPipe\` validates only parameters that declare one:

\`\`\`ts
app.useGlobalPipes(new StandardSchemaValidationPipe());

@Post('users')
create(@Body({ schema: createUserSchema }) dto: CreateUserDto) {
  return this.usersService.create(dto);
}
\`\`\`

Measured on NestJS 12: without \`StandardSchemaValidationPipe\` registered, a route with \`@Body({ schema })\` accepted \`{ "name": 5 }\` with 201, because the decorator only stores metadata. With \`StandardSchemaValidationPipe\` registered, the same request returned 400 with \`["name: Invalid input: expected string, received number"]\`. Both pipes can be registered together: a class-typed body was still validated by \`ValidationPipe\` in the same app.

With the NestJS 12 \`StandardSchemaValidationPipe\`, unknown keys are decided by the schema. The docs list: \`z.object()\` strips unknown properties, like \`whitelist\`; \`z.strictObject()\` rejects them, like \`forbidNonWhitelisted\`; \`z.looseObject()\` keeps them. Measured: \`z.object()\` removed \`role\`, and \`z.strictObject()\` reported \`Unrecognized key: "role"\`. Arrays are validated element by element with \`z.array()\`, and \`@Body({ schema: z.array(item).max(3) })\` rejected 4 items with \`["Too big: expected array to have <=3 items"]\`.

### Coercion in Zod

Zod has the same boolean trap if you choose the wrong tool. Measured: \`z.boolean()\` rejects \`"false"\`; \`z.coerce.boolean()\` applies \`Boolean()\` and turns \`"false"\` into \`true\`; and \`z.stringbool()\` parses \`"false"\` as \`false\`. Measured with a query schema using \`z.coerce.number()\` and \`z.stringbool()\`: \`{ page: "2", active: "false" }\` became \`{ page: 2, active: false }\`.

### \`nestjs-zod\`

Before NestJS 12, the common way to use Zod was the community package \`nestjs-zod\` (current version 5.7.0, which supports NestJS 10, 11 and 12 and Zod 3.25 or 4). It creates DTO classes from schemas with \`createZodDto\`, validates with \`ZodValidationPipe\`, serializes responses with \`ZodSerializerInterceptor\`, and generates OpenAPI documentation. Its \`strictSchemaDeclaration\` option throws when a parameter is not typed with a Zod DTO, which catches forgotten schemas. On NestJS 12, the built-in pipe covers the basic validation case, and \`nestjs-zod\` remains useful for its OpenAPI integration and helpers.

### Trade-offs

| | \`class-validator\` DTOs | Zod / Standard Schema |
|---|---|---|
| Source of truth | decorators on a class; the type is written by hand and can drift from the rules | the schema; the type is inferred |
| NestJS integration | \`ValidationPipe\`, mapped types, Swagger CLI plugin | \`StandardSchemaValidationPipe\` (NestJS 12), \`nestjs-zod\`, Standard JSON Schema for OpenAPI |
| Unknown keys | kept by default; \`whitelist\` strips, \`forbidNonWhitelisted\` rejects | stripped by default with \`z.object()\`; strict or loose variants |
| Nested objects and arrays | need \`@ValidateNested()\` and \`@Type()\`; array bodies need \`ParseArrayPipe\` | nested schemas and \`z.array()\` work directly |
| Composition | inheritance, mapped types, groups | schema methods: \`partial\`, \`pick\`, \`omit\`, \`extend\`, refinements |
| Existing codebases | most NestJS projects, including your Memora and Book Finder | growing adoption, recommended by NestJS for new config validation |

Neither is automatically safer. Both need explicit limits, careful coercion and mapping to domain fields.

---

## 14. Performance and testing

### Performance

Validation costs CPU on every request, but for typical DTOs it is small compared with database and network time. In a microbenchmark on this machine, \`plainToInstance\` plus \`validate\` with \`whitelist\` and \`forbidNonWhitelisted\` for a small DTO with a nested address took about **13 microseconds** per call, and an equivalent Zod \`safeParse\` about **0.5 microseconds**. Over loopback HTTP, the average request took about 0.65 ms with the global pipe and 0.39 ms without it, which includes routing and serialization. Treat these numbers as orders of magnitude, not benchmarks: they depend on hardware, DTO size and payload. A difference of a few microseconds is irrelevant next to a database round trip, which takes milliseconds, so performance is not a criterion for choosing a validation library: the real criteria are inferred typing, using the same validation on the front end and the back end, and the ecosystem. The practical risks are large payloads and large arrays (chapter 11), not the cost of validating a normal request.

### Testing DTOs

Test validation at two levels.

**Unit tests for rules**, calling \`plainToInstance\` and \`validate\` directly:

\`\`\`ts
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

const options = { whitelist: true, forbidNonWhitelisted: true };

it('rejects an invalid email', async () => {
  const dto = plainToInstance(CreateUserDto, { email: 'nope', name: 'Ana' });
  const errors = await validate(dto, options);
  expect(errors.map((e) => e.property)).toContain('email');
});
\`\`\`

Unit tests are fast, but they do not prove that the application registers the pipe with the same options, or that the parameter is typed with the class.

**End-to-end tests** with \`@nestjs/testing\` and \`supertest\` boot the app the same way \`main.ts\` does, including the global pipe, and send real requests:

\`\`\`ts
const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
const app = moduleRef.createNestApplication();
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
await app.init();

await request(app.getHttpServer())
  .post('/users')
  .send({ email: 'ana@example.com', name: 'Ana', role: 'admin' })
  .expect(400);
\`\`\`

Cases worth covering:

- a valid request succeeds;
- each required field missing, and each field with the wrong type;
- an extra field, asserting it is stripped or rejected as configured;
- nested objects invalid, and nested extra fields;
- \`null\` for optional fields;
- query strings converted correctly, including \`"false"\` for booleans;
- arrays over the maximum size;
- the error body shape, so clients and the global filter stay consistent.

If the global pipe is configured in \`main.ts\`, extract that configuration into a function and call it from both \`main.ts\` and the tests, so the tests cannot pass with options that production does not use.

---
## 15. Bridge to your experience: validation in Memora and Book Finder

Two of your public NestJS repositories show the decorator-based approach in practice. Everything below was checked in the code on their default branches.

### Memora (\`memora-chat\`, backend package)

\`main.ts\` registers a global pipe with the strict configuration:

\`\`\`ts
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
\`\`\`

The DTOs use explicit conversions and normalization instead of implicit conversion:

- \`SendMessageDto\` trims \`content\` with \`@Transform()\`, then checks \`@IsString()\`, \`@IsNotEmpty()\` and \`@MaxLength(4000)\`. \`conversationId\` is \`@IsOptional() @IsString()\`.
- \`GetMessagesQueryDto\` converts \`limit\` with \`@Type(() => Number)\` and checks \`@IsInt()\`, \`@Min(1)\` and \`@Max(100)\`, with a default of 40. That is the explicit conversion recommended in chapter 4, plus a maximum for pagination.
- \`RegisterDto\` and \`LoginDto\` normalize the email with a transform that trims and lowercases it, and only if it is a string.
- \`UpdateProfileDto\` allows \`customInstructions\` to be \`null\` on purpose: an empty string becomes \`null\`, and \`@ValidateIf((_, value) => value !== null && value !== undefined)\` lets \`null\` through while \`@IsString()\` and \`@MaxLength(1000)\` still reject other invalid values. That is the explicit nullable pattern from chapter 5.
- \`UsersService.updateMe\` builds the Prisma \`data\` object field by field, adding each property only when it is not \`undefined\`, and rejects an empty update. It does not spread the DTO.

One improvement: \`conversationId\` in \`SendMessageDto\` is checked only as a string. In \`schema.prisma\`, every model, including \`Conversation\`, generates its id with \`@default(cuid())\`, so do **not** use \`@IsUUID()\` here or \`ParseUUIDPipe\` on conversation or user memory routes: they would reject valid ids. Use \`@IsString()\`, \`@IsNotEmpty()\` and \`@MaxLength()\`, plus \`@Matches()\` with a pattern that fits the CUIDs Prisma generates, and validate the \`@Param('id')\` of those routes with a small custom pipe or a params DTO using the same rules. The service already filters by \`userId\`, so a malformed id that gets through ends as a not-found error rather than exposing another user's conversation.

Another one: \`User.firstName\`, \`User.lastName\` and \`User.memoryEnabled\` are required columns, but \`UpdateProfileDto\` uses \`@IsOptional()\` on them. Sending \`null\` therefore passes validation and reaches Prisma. Use \`@ValidateIf((_, value) => value !== undefined)\` for those three fields. \`customInstructions\` is a nullable column, so accepting \`null\` there is correct.

### Book Finder (\`book-finder-backend\`)

Book Finder has a **security bug**: mass assignment. **Fix it before you mention it** in an interview.

\`main.ts\` registers \`app.useGlobalPipes(new ValidationPipe())\` with default options, so declared fields are validated but extra fields are not stripped. \`CreateListDto\` declares only \`name\` and \`list_visibility\`. \`POST /app/list\` requires authentication and passes the user's id from the token to \`createList\`, but the service then lets the body override it:

\`\`\`ts
const list = await this.prismaService.list.create({
  data: {
    userId: requestedUserId, // from the token
    type: listType,
    ...data,                 // anything in the request body wins
  },
});
\`\`\`

A client can send \`{ "name": "My new list", "userId": "<another user's id>" }\` and create a list owned by that other user. This is **mass assignment leading to horizontal privilege escalation**: one user writes data as another user with the same level of privilege. In the same way, \`createUser\` and \`updateUser\` in \`user.service.ts\` pass the DTO straight to Prisma, and so does \`updateList\`, so a client can write any model column or relation that Prisma accepts, even if the DTO does not declare it. \`updateUser\` does check that the caller owns the user, but that only limits which record is changed, not which fields.

A local proof reproduced \`createList\` with the same DTO rules and Prisma 5.18.0, the version Book Finder locks, on a SQLite copy of the \`List\` and \`User\` models. The caller was user A, and the body contained user B's id as \`userId\` plus \`type: 0\`:

| Configuration | Stored result |
|---|---|
| default \`ValidationPipe()\`, original spread | 201, list owned by **user B**, \`type: 0\` |
| \`whitelist: true\`, original spread | 201, list owned by user A, \`type: 1\` |
| \`whitelist: true\` + \`forbidNonWhitelisted: true\` | 400, \`["property userId should not exist", "property type should not exist"]\` |
| fixed handler, even with the default pipe | 201, list owned by user A, \`type: 1\` |

The same default pipe also let an update that passed the whole body to Prisma change \`User.profile_visibility\`, a field the test DTO did not declare.

The fix has two parts. First, enable a global whitelist, so every route drops unexpected fields. Adding \`forbidNonWhitelisted: true\` also rejects them explicitly:

\`\`\`ts
app.useGlobalPipes(
  new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
);
\`\`\`

Second, build the persistence object explicitly, and set \`userId\` from the token last:

\`\`\`ts
const list = await this.prismaService.list.create({
  data: {
    name: data.name,
    ...(data.list_visibility !== undefined ? { list_visibility: data.list_visibility } : {}),
    type: listType,
    userId: requestedUserId, // from the token, set last
  },
});
\`\`\`

Apply the same explicit mapping to \`updateList\`, \`createUser\` and \`updateUser\`, and add a regression test that sends another user's id and checks that it never owns the new list.

This is the best interview story for this question, once the fix is in place: **"I found a mass assignment in my own project and fixed it like this."**

> "In Book Finder, a NestJS project of mine, the global ValidationPipe used the default options, which don't enable whitelist. In createList I spread the request body after the user id from the token, so a client could send another user's id and create a list as that user. Some other services passed the DTO straight to Prisma too. I fixed it in two layers. I enabled whitelist globally, together with forbidNonWhitelisted so unexpected fields get a 400, and I changed the services to build the persistence object field by field, setting the user id from the token last. Memora already follows this pattern: its pipe uses whitelist, forbidNonWhitelisted and transform, and profile updates are built field by field."

Separately, responses remove \`password\` with \`omit(user, ['password'])\`, which works only as long as every response path calls it; selecting the public fields would fail safe.

---

## 16. How to answer Q20 in an interview

When the interviewer asks: *"How do you validate and transform incoming request data in NestJS, and how do you prevent clients from passing unexpected fields to your application?"*, aim for a structured answer of about 90 seconds.

1. **Types are not validation.** TypeScript types are erased at compile time, so a body typed with an interface or a class is just a plain object at runtime. DTOs must be classes, imported as values, so \`ValidationPipe\` can find their decorator metadata.
2. **ValidationPipe.** Register it globally. It converts the plain payload into a DTO instance with \`plainToInstance\` and runs the \`class-validator\` rules, returning 400 by default when they fail.
3. **Unexpected fields.** \`whitelist: true\` strips properties without validation decorators. \`forbidNonWhitelisted: true\` rejects them, but only together with \`whitelist\`.
4. **Transformation.** Use \`transform: true\` and explicit \`@Type()\` or \`@Transform()\`. Be careful with \`enableImplicitConversion\`, which turns the string \`"false"\` into \`true\`. Transforming is not validating.
5. **Mapping.** Never pass the body straight to the ORM. Map allowed fields, and take owner, tenant and role from the authenticated context.
6. **Nested data and rules.** Nested objects need \`@ValidateNested()\` and \`@Type()\`, arrays need \`each: true\` and a maximum size, and DTO validation checks shape, while business rules belong to the domain.

### Example spoken answer

> "First, I don't rely on TypeScript for validation. Types are erased when the code is compiled, so at runtime the request body is just a plain object. If the DTO is an interface, Nest sees the metatype Object and the ValidationPipe skips it. So I write DTOs as classes with class-validator decorators, and I import them as values, not with import type.
>
> Then I register ValidationPipe globally. For each parameter typed with a DTO class, it uses class-transformer to turn the plain payload into an instance of that class, and then class-validator checks the decorators. If something is invalid, it throws a 400 by default, and I can customize the error shape with exceptionFactory so it matches the rest of the API.
>
> To prevent unexpected fields, I enable whitelist, which strips properties that have no validation decorator, and usually forbidNonWhitelisted as well, which rejects the request instead. forbidNonWhitelisted does nothing without whitelist. But I don't stop there: I never pass the body directly to the ORM. I map only the allowed fields, and I take the owner, the tenant and the role from the authenticated user, not from the request.
>
> For transformation, I enable transform and convert explicitly, for example Type(() => Number) for query parameters, or Transform for booleans and trimming. I'm careful with enableImplicitConversion, because it uses Boolean() for boolean fields, and Boolean of the string 'false' is true. And transforming a value doesn't mean it's valid, so the validation decorators still run after conversion.
>
> For nested objects I use ValidateNested together with Type, because without Type the nested value stays a plain object and isn't validated properly. Arrays of objects need each true, and I set ArrayMaxSize and MaxLength to limit resource usage. Finally, the DTO checks the shape of the input, while business rules, like uniqueness or permissions, belong to the domain and the database, for example a unique index for unique emails."

### Connecting to your experience

You can add: "In Memora, a NestJS project of mine, the global ValidationPipe uses whitelist, forbidNonWhitelisted and transform. Query limits are converted with Type(() => Number) and capped with Max, strings are trimmed with Transform, and profile updates are built field by field instead of spreading the DTO. I found a mass assignment in my own project, Book Finder, and fixed it like this: the default ValidationPipe didn't strip extra fields, and createList spread the body after the user id, so a client could create a list as another user; I enabled whitelist globally and built the persistence object explicitly, with the user id from the token set last." **Fix Book Finder before you mention it**, and only say what the code shows.

### Common interviewer traps

- Saying that TypeScript validates request data, or typing a body with an interface.
- Importing a DTO with \`import type\`.
- Thinking the default \`ValidationPipe\` removes extra fields.
- Enabling \`forbidNonWhitelisted\` without \`whitelist\`.
- Enabling \`enableImplicitConversion\` and trusting boolean query parameters.
- Forgetting \`@Type()\` on nested objects.
- Typing a body as \`CreateDto[]\` and assuming the elements are validated.
- Assuming \`@IsOptional()\` rejects \`null\`.
- Checking uniqueness in a validator and treating it as a guarantee.
- Spreading the DTO into \`prisma.model.create({ data })\`.

---`,
  sources: [
    {
      "title": "Validation (ValidationPipe, options, whitelist, transform, mapped types, StandardSchemaValidationPipe)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/techniques/validation",
      "type": "doc"
    },
    {
      "title": "Pipes (PipeTransform, ArgumentMetadata, metatype, built-in Parse pipes)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/pipes",
      "type": "doc"
    },
    {
      "title": "Serialization (ClassSerializerInterceptor, @Exclude, @SerializeOptions)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/techniques/serialization",
      "type": "doc"
    },
    {
      "title": "Configuration (schema validation, validate function)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/techniques/configuration",
      "type": "doc"
    },
    {
      "title": "OpenAPI mapped types",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/openapi/mapped-types",
      "type": "doc"
    },
    {
      "title": "Migration guide: NestJS 11 to 12 (Standard Schema support, errorFormat)",
      "author": "NestJS Docs",
      "url": "https://docs.nestjs.com/migration-guide",
      "type": "doc"
    },
    {
      "title": "class-validator README (decorators, nested objects, whitelisting, groups, custom validators)",
      "author": "typestack",
      "url": "https://github.com/typestack/class-validator",
      "type": "doc"
    },
    {
      "title": "class-transformer README (plainToInstance, @Type, implicit conversion)",
      "author": "typestack",
      "url": "https://github.com/typestack/class-transformer",
      "type": "doc"
    },
    {
      "title": "Zod documentation",
      "author": "Zod",
      "url": "https://zod.dev/",
      "type": "doc"
    },
    {
      "title": "nestjs-zod",
      "author": "Ben Lorantfy",
      "url": "https://github.com/BenLorantfy/nestjs-zod",
      "type": "doc"
    },
    {
      "title": "Standard Schema specification",
      "author": "Standard Schema",
      "url": "https://standardschema.dev/",
      "type": "doc"
    },
    {
      "title": "Mass Assignment Cheat Sheet",
      "author": "OWASP",
      "url": "https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html",
      "type": "doc"
    },
    {
      "title": "Input Validation Cheat Sheet",
      "author": "OWASP",
      "url": "https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html",
      "type": "doc"
    },
    {
      "title": "TypeScript Handbook: The Basics (Erased Types)",
      "author": "Microsoft",
      "url": "https://www.typescriptlang.org/docs/handbook/2/basic-types.html",
      "type": "doc"
    },
    {
      "title": "RFC 9457: Problem Details for HTTP APIs",
      "author": "IETF",
      "url": "https://www.rfc-editor.org/rfc/rfc9457.html",
      "type": "doc"
    },
    {
      "title": "GHSA-fj58-h2fr-3pp2 (CVE-2019-18413): class-validator validation bypass, forbidUnknownValues default changed in 0.14.0",
      "author": "GitHub Advisory Database",
      "url": "https://github.com/advisories/GHSA-fj58-h2fr-3pp2",
      "type": "doc"
    },
    {
      "title": "GHSA-mrhx-c7xc-m3w5 (CVE-2023-54404): Zod memory exhaustion with oversized arrays",
      "author": "GitHub Advisory Database",
      "url": "https://github.com/advisories/GHSA-mrhx-c7xc-m3w5",
      "type": "doc"
    }
  ],
  videos: [
    {
      "title": "NestJS DTO Schemas, Validation & Pipes Tutorial",
      "channel": "Dave Gray",
      "url": "https://www.youtube.com/watch?v=ZLp92Iw0rkI",
      "duration": "29:48"
    },
    {
      "title": "💥 NestJs Data Validation with ValidationPipe",
      "channel": "Angular University",
      "url": "https://www.youtube.com/watch?v=OzbP6t-6JuI",
      "duration": "9:12"
    },
    {
      "title": "NestJS Validation 🔥 Class Validator Tutorial (DTOs, Pipes, Errors)",
      "channel": "NestJS Simplified",
      "url": "https://www.youtube.com/watch?v=ueZHkMfFOys",
      "duration": "21:26"
    }
  ],
  interviewQuestion: {
    question: "How do you validate and transform incoming request data in NestJS, and how do you prevent clients from passing unexpected fields to your application?",
    tips: `- Diferencie tipagem estática de validação em runtime: uma interface TypeScript não valida JSON recebido pela rede.
- Explique o uso de DTOs em classes e ValidationPipe com decorators de validação.
- Diferencie whitelist, que remove propriedades sem decorators de validação, de forbidNonWhitelisted, que pode rejeitar a entrada quando usado com whitelist.
- Fale de transformação explícita de parâmetros e tenha cuidado com coerções automáticas, especialmente booleanos e números. Não presuma que transformar é o mesmo que validar.
- Não passe o corpo inteiro diretamente ao ORM. Mapeie campos permitidos e derive tenant, dono e permissões do contexto autenticado.
- Mencione validação de objetos aninhados quando aplicável, sem confundir validação de formato com regras de negócio.`,
  },
  followUps: [
    {
      "question": "Why can't a TypeScript interface validate a request body?",
      "answerOutline": "- Type annotations, interfaces and type aliases are erased at compile time and never change runtime behavior.\n- Nest reads the parameter metatype from emitted decorator metadata. An interface leaves `Object` as the metatype, and `ValidationPipe` skips `Object`, `Array` and primitive constructors.\n- Measured: an interface-typed body accepted `{ \"name\": 123, \"role\": \"admin\" }` with 201 even with whitelist and forbidNonWhitelisted enabled.\n- Use classes, and import them as values, not with `import type`."
    },
    {
      "question": "What does ValidationPipe do internally?",
      "answerOutline": "- It skips parameters without a class metatype, replaces a missing body with an empty object, and strips `__proto__`, `prototype` and `constructor` keys.\n- It calls `plainToInstance` to create a DTO instance, then `class-validator`'s `validate` to run the decorator rules.\n- On errors it throws the exception from `exceptionFactory` (a `BadRequestException` by default). On success it returns the instance if `transform` is true, otherwise a plain object."
    },
    {
      "question": "What is the difference between whitelist and forbidNonWhitelisted?",
      "answerOutline": "- `whitelist: true` removes properties that have no validation decorator, including declared properties without decorators.\n- `forbidNonWhitelisted: true` rejects the request with messages like `property role should not exist`, but only if `whitelist` is also true. Alone, it has no effect, and Nest logs a warning.\n- Measured: the default pipe kept `role: \"admin\"`; whitelist removed it; forbidNonWhitelisted alone kept it; both together returned 400."
    },
    {
      "question": "Is whitelist enough to prevent mass assignment?",
      "answerOutline": "- It removes undeclared fields, but it is one layer. If the pipe is missing on a route, or the parameter is typed in a way that skips validation, extra fields get through.\n- Map the DTO to the fields the client may set, and derive owner, tenant and role from the authenticated context.\n- Watch the order of spreads: `{ ownerId: user.id, ...dto }` lets a client `ownerId` win.\n- Whitelisting does not replace authorization on the target resource."
    },
    {
      "question": "Why is enableImplicitConversion dangerous for booleans?",
      "answerOutline": "- With implicit conversion, `class-transformer` converts a property to its reflected type, and for `Boolean` it calls `Boolean(value)`.\n- `Boolean(\"false\")` is `true`, because any non-empty string is truthy. Measured: body `\"newsletter\": \"false\"` and query `?active=false` both became `true`.\n- Without it, `\"false\"` fails `@IsBoolean()`, which is safer. For query strings, use an explicit `@Transform()` that maps `\"true\"` and `\"false\"` and leaves anything else unchanged so validation rejects it."
    },
    {
      "question": "What happens if a nested object has @ValidateNested but no @Type?",
      "answerOutline": "- The nested value stays a plain object, whose constructor is `Object`, so `class-validator` does not find the nested class rules.\n- Measured: with the default pipe the invalid nested object was accepted; with whitelist its keys were stripped and the handler received `{}`; with forbidNonWhitelisted the request failed with `property street should not exist`.\n- Add `@Type(() => NestedDto)`, and `@ValidateNested({ each: true })` for arrays of objects."
    },
    {
      "question": "Does @IsOptional() allow null?",
      "answerOutline": "- Yes. `@IsOptional()` skips the other validators when the value is `null` or `undefined`, so `{ \"title\": null }` passes and `null` can reach the service or database.\n- For a field that may be omitted but not null, use `@ValidateIf((_, value) => value !== undefined)` with the other validators.\n- `PartialType()` behaves like `@IsOptional()`; pass `{ skipNullProperties: false }` to reject `null`.\n- If `null` means \"clear this field\", allow it explicitly."
    },
    {
      "question": "How do you validate a body that is an array?",
      "answerOutline": "- `@Body() dtos: CreateDto[]` has metatype `Array`, which `ValidationPipe` skips. Measured: an array of invalid users returned 201.\n- Use `@Body(new ParseArrayPipe({ items: CreateDto }))`, or wrap the array in a DTO property with `@ValidateNested({ each: true })`, `@Type()` and `@ArrayMaxSize()`.\n- With schemas, `z.array(schema).max(n)` validates elements and size directly."
    },
    {
      "question": "How do you validate headers in NestJS?",
      "answerOutline": "- Nest applies pipes to body, query, param, file and cookie parameters and to custom decorators, but not to `@Headers()`. Measured: a header DTO on `@Headers()` accepted an invalid UUID.\n- Use a custom parameter decorator that returns an object typed with a DTO class, and set `validateCustomDecorators: true`. Measured: the invalid UUID was then rejected with 400.\n- Or validate the header in a guard or in the handler, and never trust client-supplied identity or tenant headers without authentication."
    },
    {
      "question": "How should validation errors be returned?",
      "answerOutline": "- The default is 400 with `message` as an array of strings, including nested paths such as `address.city`. NestJS 12 adds `errorFormat: 'grouped'`, which makes `message` an object keyed by path.\n- Use `exceptionFactory` to produce the same error shape as the global exception filter, for example RFC 9457 Problem Details with a stable code and a list of field errors (Q16, Q19).\n- Do not return raw `ValidationError` objects: leaf errors carry the submitted `value`, which can leak passwords or tokens."
    },
    {
      "question": "Can a custom async validator guarantee that an email is unique?",
      "answerOutline": "- No. It is a check-then-act race: concurrent requests can both see the email as free before either inserts. The unique index is the guarantee (Q16, Q2).\n- Catch the unique violation, such as Prisma `P2002`, and return a conflict response.\n- `validateSync` ignores async validators, so such a check does nothing in synchronous validation."
    },
    {
      "question": "Where do you draw the line between DTO validation and business rules?",
      "answerOutline": "- The DTO checks shape and format that can be decided from the request alone: types, required fields, lengths, formats, enum values, sizes and unknown fields.\n- Business rules depend on stored state, the caller or invariants: permissions, plan limits, state transitions, uniqueness. They belong to domain entities and application services, so every entry point enforces them.\n- In a hexagonal design, the controller validates and maps the DTO to a command, and the domain protects its invariants."
    },
    {
      "question": "How do you avoid leaking fields in responses?",
      "answerOutline": "- `ClassSerializerInterceptor` applies `@Exclude()` and `@Expose()` only to class instances. Measured: a plain object returned with `passwordHash` exposed it.\n- Prefer an allow list: a response DTO with `@Expose()` on each field and `excludeExtraneousValues: true`, or `@SerializeOptions({ type })`, or selecting fields in the query.\n- `@Exclude()` is a deny list: a new sensitive column is exposed until someone remembers to exclude it."
    },
    {
      "question": "How do you protect validation from denial of service?",
      "answerOutline": "- Limit the body size before parsing. The Express JSON parser defaults to 100kb; measured, a 120 KiB body returned 413.\n- Limit arrays with `@ArrayMaxSize()` and strings with `@MaxLength()`. With Zod before 4.6.6, large arrays of invalid elements could accumulate huge numbers of issues (GHSA-mrhx-c7xc-m3w5).\n- Bound string lengths before applying regular expressions."
    },
    {
      "question": "How do you validate data that does not come from HTTP?",
      "answerOutline": "- Queue payloads: in the worker, run `plainToInstance` and `validateSync` with whitelist, and fail malformed jobs without retries, for example with BullMQ's `UnrecoverableError`.\n- Configuration: `@nestjs/config` validates environment variables at startup with `validationSchema` (Standard Schema such as Zod in NestJS 12, or Joi v18+) or a custom `validate` function.\n- OWASP recommends validating data from queues, internal APIs and stored records when it crosses a trust boundary."
    },
    {
      "question": "Would you use Zod instead of class-validator?",
      "answerOutline": "- Zod infers the TypeScript type from the schema, needs no decorators or reflection, handles nested objects and arrays directly, and strips unknown keys by default with `z.object()`; `z.strictObject()` rejects them.\n- NestJS 12 supports it natively through `StandardSchemaValidationPipe` and the `schema` option on parameter decorators; `nestjs-zod` is the established community integration.\n- class-validator fits existing class-based DTOs, mapped types and the Swagger plugin. Either way, set size limits, convert explicitly and map fields before persistence."
    }
  ],
  exercise: `## Exercise: Prove how ValidationPipe treats extra, nested and converted fields

Build a small NestJS app and check each behavior with real requests.

### Part 1: Setup
1. Create a NestJS app with \`class-validator\` and \`class-transformer\`.
2. Create \`CreateNoteDto\` with \`@IsString() @IsNotEmpty() @MaxLength(200) content: string\` and an optional \`pinned?: boolean\` with no decorator.
3. Add \`POST /notes\` that returns the body it received, and log whether it is an instance of the DTO.

### Part 2: Unexpected fields
1. Send \`{ "content": "hello", "ownerId": "victim", "role": "admin" }\` with no pipe, with \`new ValidationPipe()\`, with \`whitelist: true\`, with \`forbidNonWhitelisted: true\` alone, and with both.
2. Record the status and the body the handler received in each case.
3. Change the handler to save \`{ ownerId: 'user-from-token', ...dto }\` into an in-memory array, then change it to map only \`content\` and set \`ownerId\` from a fixed authenticated user. Compare the stored rows.

### Part 3: Transformation and nested data
1. Add a query DTO with \`limit\` and \`active\`. Send \`?limit=5&active=false\` with \`transform: true\`, then with \`transformOptions: { enableImplicitConversion: true }\`. Fix \`active\` with an explicit \`@Transform()\`.
2. Add a nested \`address\` with \`@ValidateNested()\`, once without and once with \`@Type(() => AddressDto)\`, and send an invalid city.
3. Send \`{ "content": null }\` with \`@IsOptional()\` and with \`@ValidateIf((_, v) => v !== undefined)\`.
4. Add \`@Body() dtos: CreateNoteDto[]\` and send an array with an invalid item.

### Part 4: Errors and tests
1. Write an \`exceptionFactory\` that returns a 422 body with \`code: "VALIDATION_FAILED"\` and a list of \`{ field, messages }\`, without submitted values.
2. Write e2e tests with \`supertest\` for a valid request, an extra field, an invalid nested object, \`null\` on an optional field, and the error shape.

### What "done" looks like
- You can show extra fields kept, stripped and rejected depending on the options.
- The stored row never contains client-supplied \`ownerId\` or \`role\`.
- \`active=false\` reaches the handler as \`false\`.
- Nested objects are validated, and \`null\` is rejected where it is not allowed.
- The tests boot the app with the same pipe options as production.`,
  checklist: [
    {
      "id": "c1",
      "label": "Explain why TypeScript types and interfaces do not validate runtime input, and use DTO classes imported as values"
    },
    {
      "id": "c2",
      "label": "Configure a global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`, and explain why forbid needs whitelist"
    },
    {
      "id": "c3",
      "label": "Convert explicitly with `@Type()` and `@Transform()`, and avoid the `\"false\"` boolean trap of implicit conversion"
    },
    {
      "id": "c4",
      "label": "Validate nested objects with `@ValidateNested()` and `@Type()`, arrays with `each: true` and `@ArrayMaxSize()`, and handle `null` on optional fields deliberately"
    },
    {
      "id": "c5",
      "label": "Map DTO fields explicitly, derive owner, tenant and role from the authenticated context, and keep business rules in the domain"
    },
    {
      "id": "c6",
      "label": "Shape validation errors with `exceptionFactory` consistently with the global filter, without leaking submitted values"
    },
    {
      "id": "c7",
      "label": "Give the 90-second answer to Q20 and connect it to Memora and Book Finder without inventing details"
    }
  ],
  sourceQuestion: 20,
};
