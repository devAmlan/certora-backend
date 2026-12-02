# CLAUDE.md

Backend conventions for this project. Follow every rule here unless the user explicitly says otherwise. When existing code disagrees with this file, follow this file for new code and do not "fix" unrelated old code without being asked.

---

## 1. Tech stack (do not substitute)

| Concern                     | Choice                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Runtime                     | Node.js 22 (ESM, `"type": "module"`). Bun is used only as the test runner.                                  |
| Package manager             | **pnpm** (pinned via corepack in Docker). Never use npm/yarn to add deps.                                   |
| Language                    | TypeScript 5, `strict: true`, `verbatimModuleSyntax: true`, `moduleResolution: "bundler"`                   |
| HTTP framework              | **Hono** v4 served with `@hono/node-server` (`createAdaptorServer`)                                         |
| Routing + validation + docs | **`@hono/zod-openapi`** (`OpenAPIHono`, `createRoute`) with **Zod v4**                                      |
| API docs UI                 | `@scalar/hono-api-reference` at `/v1/docs`, spec at `/v1/openapi`                                           |
| Database                    | **PostgreSQL** via `pg` Pool + **Drizzle ORM** (`drizzle-orm/node-postgres`), `drizzle-kit` for migrations  |
| Auth                        | **better-auth** with `drizzleAdapter(db, { provider: "pg" })`, `admin` + `openAPI` plugins, cookie sessions |
| Authorization               | **RBAC** on workspace roles (`owner` / `admin` / `member`), permission matrix in code                       |
| Cache                       | **Redis** via `ioredis` (singleton client + `RedisCache` wrapper)                                           |
| Queues / background jobs    | **AWS SQS** (`@aws-sdk/client-sqs`) + standalone long-polling worker processes                              |
| Other AWS                   | S3 (+ presigner), SES (email), EventBridge Scheduler                                                        |
| Realtime                    | `ws` WebSocket servers attached to the Node HTTP server                                                     |
| Observability               | OpenTelemetry (`@hono/otel`, `@opentelemetry/sdk-node`), `hono/logger`, `hono/request-id`                   |
| Lint/format                 | **Biome** 2.x (no ESLint, no Prettier)                                                                      |
| Build                       | `tsc && tsc-alias && fix-esm-import-path dist`                                                              |
| Dev runner                  | `tsx` (`tsx watch` for hot reload), `concurrently` for multi-process, `cross-env` for env vars              |
| Deploy                      | Multi-stage Docker (`node:22-alpine`), non-root user, PM2 in the container, GitHub Actions → GHCR → EC2     |

---

## 2. Commands

```bash
pnpm dev               # cross-env NODE_ENV=development tsx --env-file=.env.development src/server.ts
pnpm dev:watch         # same with tsx watch
pnpm build             # tsc && tsc-alias && fix-esm-import-path dist
pnpm prod              # node --env-file=.env.production dist/server.js
pnpm test              # bun test
pnpm lint              # biome check .
pnpm fix               # biome check . --write
pnpm format            # biome format . --write
pnpm typecheck         # tsc --noEmit

pnpm db:generate       # drizzle-kit generate --config=src/drizzle/drizzle.config.ts
pnpm db:migrate        # drizzle-kit migrate --config=src/drizzle/drizzle.config.ts
pnpm db:studio         # drizzle-kit studio
```

Script naming rules:

- Environment-specific variants get a suffix: `:dev`, `:prod`, `:dry-run`, `:dry-run:prod`.
- Every env-specific script loads its env with `--env-file=.env.development` / `--env-file=.env.production` (never hard-code values).
- Every worker gets its own `<name>-worker:dev` and `<name>-worker:prod` script.
- Scripts that mutate data in bulk (imports, backfills, syncs, fixes) MUST support a dry run (`DRY_RUN=true` env or `--dry-run` flag) and have a `:dry-run` script.

**Before finishing any change, run `pnpm typecheck` and `pnpm lint`.** Fix what you introduced.

---

## 3. Project layout

```
src/
  index.ts              # loads dotenv, picks port (dev 1338 / prod 3000 unless PORT), showRoutes in dev, exports { port, fetch }
  server.ts             # Node HTTP/HTTPS server, attaches WebSockets, listens on HOST (default 0.0.0.0)
  app.ts                # root Hono app: global middleware, onError, /health, mounts /v1
  auth/auth.ts          # betterAuth config
  routes/v1/
    index.ts            # OpenAPIHono `api`: auth handler, route mounting, api.doc + Scalar (registered LAST)
    <resource>/
      index.ts          # creates `<resource>Api` OpenAPIHono, applies module middleware, calls register* fns
      schema.ts         # ALL Zod/OpenAPI schemas for this module
      get-all.ts        # one file per endpoint
      get.ts
      post.ts
      patch.ts
      delete.ts
      test/*.test.ts    # bun tests per endpoint
  repositories/<resource>/
    <resource>.ts       # Drizzle queries for the resource
    index.ts            # explicit named re-exports (functions + types)
  services/             # multi-table business workflows (transactions spanning several repositories)
  drizzle/
    db.ts               # pg Pools + drizzle clients (db, dbWrite, dbRead)
    drizzle.config.ts
    schema/<domain>/<table>.ts + index.ts   # one folder per domain
    schema/relations/   # all drizzle `relations()` live here
    schema/index.ts     # `export * from "./<domain>"` for every domain
    migrations/         # generated by drizzle-kit; committed
    seed/
  middlewares/          # auth.ts, workspace.ts, rbac.ts, cache.ts, cache-status.ts, rate-limit.ts, security-headers.ts, otel.ts ...
  libs/
    errors/             # error classes, handleError, handleZodError, openApiErrorResponses
    cache/              # redis.ts (client), rediscache.ts (wrapper), memory.ts
    rbac/               # roles + permission matrix
    types/              # hono-types.ts (HonoEnv), db-types.ts (DB, TX, DBOrTX)
    sqs/ s3/ email/ scheduler/ ...   # one folder per integration
    utils/
  workers/              # standalone SQS consumer processes (one file per worker)
  websocket/            # ws servers, attached in server.ts
  webhooks/             # inbound webhook routers
  constants/
scripts/                # one-off ops / import / backfill scripts (run with tsx)
```

### Path aliases (tsconfig `paths`)

- `@/*` → `src/*` (default — use this everywhere)
- `@/drizzle/*`, `@/lib/*` (→ `src/libs/*`), `@/routes/*`, `@/middleware/*` (→ `src/middlewares/*`), `@/auth/*`

Always import across folders with `@/...`. Relative imports are only for files inside the same module (`./schema`, `./index`).

---

## 4. Code style (Biome enforces it)

- **Tabs** for indentation, **double quotes**, semicolons, trailing commas.
- Biome `recommended` lint rules; `organizeImports` is on — let `pnpm fix` sort imports.
- Use `import type { ... }` for type-only imports (required by `verbatimModuleSyntax`).
- Use `node:` prefix for Node built-ins (`node:fs`, `node:crypto`, `node:path`).
- File and folder names: **kebab-case** (`get-all.ts`, `assigned-quiz/`).
- Identifiers: camelCase for functions/variables, PascalCase for types/classes and for Zod schemas (`DepartmentSchema`, `PatchDepartmentSchema`), SCREAMING_SNAKE for constants (`CACHE_TTL`).
- Avoid `any`. Type the handler context via the module's `OpenAPIHono<HonoEnv>` instead of `c: any` or `(c as any).get(...)`.
- No dead commented-out code in new work.
- Short JSDoc on exported functions that do non-obvious work (transactions, cache invalidation, permission logic).

---

## 5. HTTP layer rules

### 5.1 App bootstrap (`app.ts`)

Middleware order on the root app:

1. `cors({ origin: fn, credentials: true, exposeHeaders: ["X-Cache-Status"] })` — origin checked against an allow-list built from `CORS_ALLOWED_ORIGINS` (comma-separated env) with sane defaults.
2. `requestId()`
3. `logger()`
4. `prettyJSON()`
5. OTel middleware
6. `app.onError(handleError)`
7. `app.route("/v1", api)`
8. `GET /health` → runs `SELECT 1`, returns `{ status: "healthy" | "unhealthy", timestamp, uptime, services: { database: {...} }, responseTime }` with 200 / 503. Docker HEALTHCHECK depends on this shape.

### 5.2 Versioned API (`routes/v1/index.ts`)

- `export const api = new OpenAPIHono<{ Variables }>({ defaultHook: handleZodError })`.
- Mount every module with `api.route("/<kebab-resource>", <resource>Api)`.
- better-auth handler mounted at `/v1/api/auth/*` for `GET/POST/PUT/DELETE`, with its own CORS block.
- `api.doc("/openapi", {...})` and the Scalar UI **must be registered after all routes**. Add a `tags` entry for every new module.

### 5.3 Module router (`routes/v1/<resource>/index.ts`)

```ts
import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { registerGetAllThings } from "./get-all";
import { registerPostThing } from "./post";

export const thingsApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

thingsApi.use(authMiddleware);

registerPostThing(thingsApi);
registerGetAllThings(thingsApi);
```

- Always pass `defaultHook: handleZodError`.
- Always type with `HonoEnv`.
- Apply `authMiddleware` at module level unless the module is intentionally public.

### 5.4 Endpoint file (one endpoint per file)

```ts
import { createRoute, z } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { updateIfExists } from "@/repositories/thing";
import type { thingsApi } from "./index";
import { PatchThingSchema, ThingIdParamSchema, ThingResponseSchema } from "./schema";

const patchRoute = createRoute({
	method: "patch",
	tags: ["thing"],
	summary: "Update a thing",
	path: "/{id}",
	middleware: [requirePermission("thing", "edit")],
	request: {
		params: ThingIdParamSchema,
		body: {
			description: "Fields to update (only provided fields change)",
			content: { "application/json": { schema: PatchThingSchema } },
		},
	},
	responses: {
		200: {
			description: "The thing was updated",
			content: { "application/json": { schema: ThingResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPatchThing = (api: typeof thingsApi) => {
	return api.openapi(patchRoute, async (c) => {
		const { id } = c.req.valid("param");
		const body = c.req.valid("json");

		const updated = await updateIfExists(id, body);
		if (!updated) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Thing not found" });
		}

		await invalidateThingCache();
		return c.json(updated, 200);
	});
};
```
Rules:

- Export a `register<Verb><Resource>` function taking `api: typeof <resource>Api` (type-only import from `./index`).
- Every route has `method`, `tags`, `summary`, `path`, `request`, `responses`.
- Every `responses` object spreads `...openApiErrorResponses`.
- Read input **only** via `c.req.valid("json" | "query" | "param")` — never `c.req.json()` / `c.req.query()` for validated routes.
- Path params use `{id}` syntax in `path`.
- Return with `c.json(data, <status>)` and an explicit status code.
- Handlers are thin: validate → authorize → call repository/service → invalidate cache → respond. DB queries belong in `repositories/`, not in the handler.

### 5.5 Schemas (`schema.ts`) — mandatory placement rule

- **All** Zod/OpenAPI schemas for a module live in that module's `schema.ts`. Never define schemas inline in endpoint files; import them.
- Import `z` from `@hono/zod-openapi` (not from `zod`) so `.openapi()` is available.
- Every field gets `.openapi({ description, example })`. Path params also get `param: { name, in: "path" }`; query params that need exact casing get `param: { name, in: "query" }`.
- Naming: `<Resource>Schema` (create/base), `Patch<Resource>Schema` (all fields optional), `<Resource>ResponseSchema`, `<Resource>IdParamSchema`, `<Resource>QuerySchema`, `Paginated<Resource>ResponseSchema`.
- Build variants with `.extend()`, `.partial()`, `.array()` instead of duplicating.
- IDs are UUIDs: `z.uuid()` / `z.string().uuid()`. Timestamps in responses: `z.iso.datetime()` or `z.string()`.
- Query booleans arrive as strings: `z.union([z.literal("true"), z.literal("false")]).optional()` and convert in the handler (`isActive === "true"`).

### 5.6 Pagination

- Offset pagination: query `limit` and `offset` (strings in query, parsed to ints), optional `search`.
- Response shape:
```ts
{ data: T[], pagination: { limit: number, offset: number, total: number } }
```

- Always use a **stable ORDER BY** (e.g. `createdAt DESC, id DESC`) so pages don't shuffle.

### 5.7 REST conventions

- Resource paths are kebab-case nouns: `/assigned-quiz`, `/coding-problem-set`.
- `GET /` list, `GET /{id}` one, `POST /` create, `PATCH /{id}` partial update, `DELETE /{id}` delete.
- Student-scoped/"me" variants are separate files (`get-all-student.ts`, `get-student.ts`).
- Admin endpoints that act on behalf of another user accept an optional `userId` query param and must verify the caller's role before honoring it.

---

## 6. Errors

All API errors have exactly this JSON shape:

```json
{
	"code": "NOT_FOUND",
	"message": "Thing not found",
	"docs": "https://.../errors/code/NOT_FOUND",
	"requestId": "<uuid>"
}
```

- Error codes (`libs/errors/error-code.ts`): `BAD_REQUEST, UNAUTHORIZED, PAYMENT_REQUIRED, FORBIDDEN, NOT_FOUND, METHOD_NOT_ALLOWED, CONFLICT, UNPROCESSABLE_ENTITY, INTERNAL_SERVER_ERROR`, with `codeToStatus` / `statusToCode` helpers.
- **Throw** `new OpenStatusApiError({ code, message })` for expected failures. Do not `return c.json({ error })` manually and do not throw bare `Error` for client errors.
  - Missing row → `NOT_FOUND`
  - Not logged in → `UNAUTHORIZED`
  - Not permitted → `FORBIDDEN`
  - Unique constraint / dependent rows exist → `CONFLICT` with a human-readable reason (e.g. "Cannot delete department: 3 active student(s) are assigned…")
- `app.onError(handleError)` logs `[requestId] Error: { message, stack, name }`, records the exception on the active OTel span, and converts `ZodError`, `OpenStatusApiError`, `HTTPException`, and unknown errors into the shape above.
- In production, 5xx messages are replaced with a generic message. Never leak stack traces or SQL to clients.
- Validation failures go through `handleZodError` (the `defaultHook`) → 400 `BAD_REQUEST`.
- Document every route's errors with `...openApiErrorResponses`.

---

## 7. Auth & authorization

### Authentication (better-auth)

- Config in `src/auth/auth.ts`: `betterAuth({ baseURL: process.env.BETTER_AUTH_URL, secret: process.env.BETTER_AUTH_SECRET, trustedOrigins, database: drizzleAdapter(db, { provider: "pg", schema }), plugins: [admin({ ac, roles }), openAPI()] })`.
- Use `databaseHooks` to enrich sessions (e.g. tenant/instance id) instead of looking it up on every request.
- Auth tables (`user`, `session`, `account`, `verification`) live in `drizzle/schema/_users`, `_auth`, `_accounts`.
- `authMiddleware` (`middlewares/auth.ts`): calls `auth.api.getSession({ headers })`, sets `c.set("user")` and `c.set("session")`, throws `UNAUTHORIZED` if missing.
- `optionalAuthMiddleware`: same but never 401s (for endpoints that behave differently when logged in).
- Request-scoped variables are typed in `libs/types/hono-types.ts` as `HonoEnv` (`user`, `session`, `workspace`). Add new context variables there.

### Authorization (RBAC)

- Tenancy: every workspace-scoped module applies `authMiddleware` then `activeWorkspaceMiddleware` (`middlewares/workspace.ts`), which sets `c.get("workspace")` = the session's active workspace with the caller's `role`.
- Roles are per workspace, stored on `workspace_member.role`: `owner` > `admin` > `member`.
- Permissions are a static matrix in code (`libs/rbac/`): role → resource → allowed actions (`view`, `create`, `edit`, `delete`, plus resource-specific ones like `issue`). No policies in the DB, with one exception:
- **Switchable permissions** (`libs/rbac/toggleable.ts`, `workspace_permission` enum): a short, explicit list the owner can turn on/off per role (`workspace_role_permission`) and per person (`workspace_member_permission`). Resolution: person's exception → role setting → matrix default; the owner always has everything. `requirePermission` applies this automatically (`services/permission-service.ts`). Today only `certificate.export`. To add one: enum value + migration, entry in `TOGGLEABLE_PERMISSIONS`, schema keys in `routes/v1/workspace/schema.ts` and `auth/schema.ts`.
- Per-route middleware in `createRoute({ middleware: [...] })`: `requirePermission("<resource>", "<action>")` (`middlewares/rbac.ts`) checks the caller's role against the matrix and throws `FORBIDDEN`. When adding a resource or action, add it to the matrix.
- Do not hand-roll role checks in handlers; use `requirePermission`.
- **Every repository query is scoped by `workspaceId`** from `c.get("workspace").id`. Never return cross-tenant data; a row in another workspace is `NOT_FOUND`, not `FORBIDDEN`.

---

## 8. Database (Drizzle + Postgres)

### Connection (`drizzle/db.ts`)

- `pg` `Pool` with `max: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 2000, maxUses: 7500`; log `connect`/`error` events.
- Throw at startup if `DATABASE_URL` is missing.
- Optional read replicas from `DATABASE_REPLICA_URLS` (comma-separated, round-robin).
- Exports: `dbWrite`, `dbRead`, and `db` (= `dbWrite`, the default). Always `drizzle(pool, { schema })` so `db.query.*` works.

### Schema rules

- One folder per domain: `schema/<domain>/<table>.ts` + `index.ts` re-export; add `export * from "./<domain>"` to `schema/index.ts`.
- All `relations()` go in `schema/relations/`.
- Table names and column names are **snake_case** in SQL, camelCase in TS: `createdAt: timestamp("created_at", { withTimezone: true })`.
- Standard columns on every entity table:

  ```ts
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
  isArchived: boolean("is_archived").default(false).notNull(),
  ```

  plus `active` boolean where the entity can be toggled, and tenant FKs (`instanceId`, `institutionId`, `ownerId`) where applicable.
- Foreign keys always declare `onDelete` explicitly (`"cascade"` for owned/join rows, `"set null"` for optional references).
- Join tables use a composite `primaryKey({ columns: [t.aId, t.bId] })`.
- Uniqueness is scoped per tenant: `unique().on(table.name, table.instanceId)`.
- Prefer soft delete (`isArchived`) for user-facing data; hard delete only when nothing references the row (check first and throw `CONFLICT`).
- Always set `updatedAt: sql\`NOW()\`` in updates.

### Migrations

- Edit schema → `pnpm db:generate` → review the SQL → commit the migration files (`src/drizzle/migrations`) → `pnpm db:migrate`.
- Never hand-edit an already-applied migration. Never use `db:push` against production.
- `drizzle.config.ts` uses `DATABASE_MIGRATION_URL || DATABASE_URL`, `strict: true`, `dialect: "postgresql"`.
- Docker entrypoint runs migrations on startup before the app.

### Repositories

- One folder per resource: `repositories/<resource>/<resource>.ts` + `index.ts` with **explicit named** re-exports (`export { create, findAll, findById, update, updateIfExists, remove } from "./<resource>"` and `export type { ... }`).
- Standard function names: `create`, `findById` (returns `row ?? null`), `findAll(filters)`, `update`, `updateIfExists` (transaction: check then update, return `null` if missing), `remove`.
- Export input types: `<Resource>CreateData`, `<Resource>UpdateData = Partial<...CreateData>`, `<Resource>Filters`.
- Build dynamic filters with a `conditions: SQL[]` array and `and(...conditions)`.
- Use `.returning()` on insert/update/delete and destructure `const [row] = ...`.
- Functions that may run inside a transaction take an optional `tx: DBOrTX = db` param (types from `libs/types/db-types.ts`: `DB`, `TX`, `DBOrTX`).
- Use `sql<number>\`COUNT(*)::int\``for counts and`Number(...)` the result.
- Use parameterized Drizzle helpers / `sql` template tags only. Never build SQL with string concatenation.
- Bulk writes: batch inserts, `onConflictDoNothing()` / `onConflictDoUpdate({ target, set })` for idempotency.

### Services

- `services/*-service.ts` for workflows touching several tables. Wrap in `db.transaction(async (tx) => { ... })`, and clear any affected caches after commit.

---

## 9. Caching (Redis)

- `libs/cache/redis.ts`: single `ioredis` client from `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `REDIS_DB`, with `retryStrategy`, `maxRetriesPerRequest: 3`, and connect/error/reconnecting logs.
- `libs/cache/rediscache.ts`: `RedisCache` wrapper (default TTL 180s, every op wrapped in a 5s timeout) exposing `get<T>`, `set(key, value, ttl)`, `deletePattern(pattern)`, `generateCacheKey(method, path, query)`.
- Cache-aside pattern for GET list endpoints:
  1. Build key with `redisCache.generateCacheKey("GET", c.req.path, { ...query, instanceIds })` — **include tenant scope in the key**.
  2. Try `get`; on hit set header `X-Cache-Status: HIT` and return.
  3. On miss query the DB, then `set(key, data, CACHE_TTL)`.
- **Every cache operation is wrapped in try/catch and must never fail the request** (graceful degradation to the DB).
- Every mutation (POST/PATCH/DELETE) invalidates the module's keys: `await redisCache.deletePattern("GET:/v1/<resource>*")` inside try/catch. Put this in a small `invalidate<Resource>Cache()` helper rather than copy-pasting.
- `cacheStatusMiddleware` sets `X-Cache-Status: MISS` by default; CORS exposes that header.
- Define TTLs as named constants at the top of the file (`const CACHE_TTL = 300; // 5 minutes`).

---

## 10. Background work (SQS workers)

- Anything slow or bursty (grading submissions, bulk enrolment, syncing, analytics, emails, audit logs) goes on a queue, not in the request.
- Producer: `libs/sqs/sqs.ts` exposes a `QUEUE_MAP` of logical queue name → URL from env (dev/prod variants via `NODE_ENV`). Routes enqueue by logical name and return immediately.
- Consumer: one file per worker in `src/workers/<name>-worker.ts`:
  - `requireEnv(key)` helper that throws on missing env at startup.
  - Infinite loop with `ReceiveMessageCommand` (long polling), process each message, then `DeleteMessageCommand` **only after success**.
  - Handlers must be **idempotent** (use `onConflictDoNothing/DoUpdate`, upserts) because SQS delivers at least once.
  - DB writes for one message happen in a single transaction.
  - Log with a clear prefix per worker.
- Each worker has `pnpm <name>-worker:dev` / `:prod` scripts and a service in `docker-compose.workers.yml`. The same Docker image runs server or worker based on `RUN_MODE`.
- Scheduled/cron work: `node-cron` inside a worker, or AWS EventBridge Scheduler (`libs/scheduler`) for per-entity schedules.

---

## 11. Realtime

- WebSocket servers (`ws`) live in `src/websocket/<feature>.ts` and export `attach<Feature>WebSocket(httpServer)`, called in `server.ts` after the adaptor server is created.
- Authenticate the upgrade request using the same better-auth session cookie.
- Use Redis for state/pub-sub shared across instances.

---

## 12. Environment & config

- Env files: `.env.development`, `.env.production` (both gitignored). Never commit secrets or `.env*` files. Provide a `.env.example` listing every key with no values.
- Load env through `--env-file` in scripts; `import "dotenv/config"` only at entrypoints (`index.ts`, `db.ts`, `auth.ts`, scripts).
- Required env is validated at startup (throw with a clear `Missing required env var: X`). Optional env has an explicit default (`process.env.X ?? "default"`).
- Booleans from env: `process.env.USE_SSL?.toLowerCase() === "true"`.
- Server binds to `HOST` default **`0.0.0.0`** (required for Docker/Nginx). Port: `PORT`, else 1338 in dev / 3000 in prod.
- Optional local HTTPS with `USE_SSL`, `SSL_CERT_PATH`, `SSL_KEY_FILE`, `SSL_CERT_FILE` (certs in gitignored `cert/`).
- Common keys: `DATABASE_URL`, `DATABASE_REPLICA_URLS`, `DATABASE_MIGRATION_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `CORS_ALLOWED_ORIGINS`, `REDIS_*`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SQS_QUEUE_URL*`, `NODE_ENV`, `PORT`, `HOST`.

---

## 13. Logging & observability

- `hono/logger` for access logs; `requestId()` on every request and the id is included in every error response and error log.
- Use `console.log` / `console.error` with a consistent prefix. Existing emoji markers: `✅` success/hit, `❌` miss/failure, `💾` cached, `🔄` invalidated/reconnecting.
- Never log secrets, tokens, passwords, or full request bodies containing PII.
- OTel: `@hono/otel` middleware on the app; errors recorded on the active span in `handleError`.

---

## 14. Testing

- Runner: **`bun test`** (`import { test, expect, afterEach } from "bun:test"`).
- Tests live next to the module: `routes/v1/<resource>/test/<endpoint>.test.ts`. Test files are excluded from `tsc` via tsconfig.
- Hit the real app in-process: `await app.request("/v1/<resource>", { method, headers: { Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify(...) })`.
- Get an authenticated cookie with the shared helper (`getAuthCookie(app)` in `libs/utils/cookie-bun-test.ts`).
- Assert the status code and validate the body against the module's Zod schema with `safeParse`.
- Clean up anything you create in `afterEach` (e.g. call the DELETE endpoint) so tests are repeatable.

---

## 15. Scripts (`scripts/`)

- One-off operational scripts (imports, backfills, data fixes, syncs) are TypeScript run with `tsx`, each with a `package.json` entry.
- They must: load env via `--env-file`, support dry-run, log what they would change, be idempotent, and process large data in batches.
- Production-affecting scripts have explicit `:prod` names so they are never run by accident.

---

## 16. Docker & deploy

- Multi-stage `Dockerfile` on `node:22-alpine`: build stage (`corepack enable`, `pnpm install --frozen-lockfile`, `pnpm build`), runtime stage (`pnpm install --prod --frozen-lockfile`, copy `dist` + `src/drizzle` for migrations).
- Run as non-root user (`nodejs`, uid 1001). `EXPOSE 1338`. `HEALTHCHECK` calls `/health` and checks `status === "healthy"`.
- Entrypoint script switches on `RUN_MODE` (default `server`): server mode waits for the DB, runs `pnpm db:migrate`, then starts under `pm2-runtime`; worker modes skip migrations and run the worker directly.
- `docker-compose.yml` / `docker-compose.dev.yml` for local Postgres + Redis; `docker-compose.workers.yml` for workers.
- CI/CD: GitHub Actions builds ARM64 images, pushes to GHCR (tags: commit SHA + `latest` on main), deploys to EC2 over SSH. Separate workflows for server, workers, and dev.

---

## 17. Git workflow

- Branches: `feature/<name>`, `fix/<name>`, `hotfix`, `dev/test` (integration), `main` (production). Never commit straight to `main`; open a PR.
- **Conventional Commits**, imperative, lower-case after the prefix:
  - `feat: add scheduling for assigned problem sets`
  - `fix: stable ordering in synced submissions pagination`
  - `refactor: ...`, `chore(db): add 0113 migration (problem_code varchar(100))`
- Commit migrations together with the schema change that produced them.
- Don't commit: `.env*`, `dist/`, `cert/`, `*.xlsx`, `*.csv`, data exports, `node_modules/`.

---

## 18. Checklist for adding a new resource

1. `src/drizzle/schema/<domain>/<table>.ts` (+ `index.ts`, add to `schema/index.ts`, relations in `schema/relations/`).
2. `pnpm db:generate`, review SQL, commit migration.
3. `src/repositories/<resource>/<resource>.ts` + `index.ts` with named exports and Create/Update/Filters types; apply tenant filters.
4. `src/routes/v1/<resource>/schema.ts` with all Zod schemas (`.openapi()` on every field).
5. One file per endpoint (`get-all.ts`, `get.ts`, `post.ts`, `patch.ts`, `delete.ts`), each exporting `register...`, using `createRoute`, `...openApiErrorResponses`, `requirePermission` middleware, `c.req.valid(...)`, `OpenStatusApiError`, cache-aside on reads, invalidation on writes.
6. `src/routes/v1/<resource>/index.ts` creating `<resource>Api` with `defaultHook: handleZodError`, `authMiddleware`, and the register calls.
7. Mount in `routes/v1/index.ts` with `api.route("/<resource>", <resource>Api)` and add an OpenAPI `tags` entry.
8. Add the resource and its actions to the RBAC permission matrix (`libs/rbac/`).
9. Tests in `routes/v1/<resource>/test/`.
10. `pnpm typecheck && pnpm lint && pnpm test`.

---

## 19. Things you must never do

- Define Zod schemas inside endpoint files.
- Query the DB directly from a route handler when a repository function should exist.
- Return errors in any shape other than the standard error JSON.
- Let a Redis failure fail a request.
- Forget cache invalidation on a mutation.
- Return data without scoping the query to the active workspace.
- Use `npm`/`yarn`, ESLint, Prettier, Express, Prisma, TypeORM, or Jest/Vitest in this project.
- Edit applied migrations or run `db:push` against production.
- Commit secrets or `.env*` files.
- Run a production data script without a dry run first.
