# Certora API

HTTP API required by the Certora frontend. Covers every screen that exists today: authentication, dashboard, design templates and the design editor, certificate templates, issuance, certificates, recipients, analytics and public verification.

This spec follows the backend conventions in `CLAUDE.md`. Where the two disagree, `CLAUDE.md` wins and this file should be updated.

---

## Conventions

### Base URL

```
/v1
```

- Public (unauthenticated) endpoints live under `/v1/public`.
- better-auth's handler is mounted at `/v1/api/auth/*`.
- OpenAPI spec: `GET /v1/openapi`. API reference UI (Scalar): `GET /v1/docs`.
- Health check (outside `/v1`): `GET /health` → `200 { "status": "healthy", … }` or `503 { "status": "unhealthy", … }`.

### Authentication

- Cookie sessions managed by **better-auth**. A successful sign-in or sign-up sets an HTTP-only, secure, same-site session cookie.
- Every endpoint outside `/v1/auth/sign-up`, `/v1/auth/sign-in`, `/v1/auth/sign-out`, `/v1/api/auth/*` and `/v1/public/*` requires a valid session (`authMiddleware`). Otherwise it returns `401 UNAUTHORIZED`.

### Tenancy (workspaces)

- Every resource belongs to a **workspace** (the tenant). Tables carry a `workspaceId` foreign key.
- The **active workspace is stored on the session** (`session.activeWorkspaceId`, set through better-auth `databaseHooks`). It is not sent by the client on each request.
- Switch workspace with `POST /v1/workspaces/{workspaceId}/activate` (see §2).
- Every query is scoped to the active workspace. A user can only read or change resources in workspaces they are a member of (`403 FORBIDDEN` otherwise; `404 NOT_FOUND` when the resource is not in the active workspace). Authorization is role-based (RBAC): the caller's role in the workspace (`owner`, `admin`, `member`) decides which actions are allowed, enforced with the `requirePermission` middleware.

### Format

- Request and response bodies are JSON (`Content-Type: application/json`) unless stated otherwise (file upload, file download).
- Field names are `camelCase`.
- Dates are ISO 8601 calendar dates (`2026-11-30`). Timestamps are ISO 8601 in UTC (`2026-11-30T14:40:02Z`).
- **All IDs are UUIDs** (`"id": "2b1f6c0e-8a4d-4c55-9f0a-3e7d2a1b9c44"`). In examples below `"<uuid>"` stands for one.
- Certificates additionally have a public `code`: a 16-character alphanumeric string (`7K2QX9M4A1BZ0P3R`). The code is what appears on the certificate, in its verification URL and in `/v1/public/*` paths. Internal endpoints address certificates by UUID `id`.

### Lists: pagination, sorting, search, filters

All list endpoints accept:

| Query param | Type          | Default      | Notes                                                                                                                                               |
| ----------- | ------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `limit`     | integer 1–100 | `100`        | Sent as a string, parsed to int.                                                                                                                    |
| `offset`    | integer ≥ 0   | `0`          | Sent as a string, parsed to int.                                                                                                                    |
| `sort`      | string        | `-createdAt` | Field name; prefix `-` for descending. `createdAt` is supported everywhere. The server always adds `id` as a final tie-breaker so pages are stable. |
| `search`    | string        | —            | Case-insensitive search over the resource's name/email fields.                                                                                      |

Filters are plain query parameters named after the field:

- `<field>=<value>` — "is". Several values are comma-separated and match any: `status=issued,expired`.
- `<field>Not=<value>` — "is not": `statusNot=draft`.
- Date ranges use `<field>From` / `<field>To`: `issueDateFrom=2026-01-01&issueDateTo=2026-06-30`.
- Booleans are the strings `"true"` / `"false"`.

Each list endpoint documents its filter fields.

List response:

```json
{
	"data": [],
	"pagination": { "limit": 100, "offset": 0, "total": 0 }
}
```

Non-paginated collections (e.g. attributes, analytics breakdowns) are returned as `{ "data": [...] }`.

### Caching

Cacheable `GET` endpoints return an `X-Cache-Status: HIT | MISS` header. Mutations invalidate the affected caches; clients never need to bust caches themselves.

### Errors

Every error uses one shape:

```json
{
	"code": "NOT_FOUND",
	"message": "Certificate not found",
	"docs": "https://…/errors/code/NOT_FOUND",
	"requestId": "<uuid>"
}
```

Validation failures are `400 BAD_REQUEST`; the `message` names the failing field(s) and reason.

| Status | `code`                  | When                                                                                                                                                                                                     |
| ------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | `BAD_REQUEST`           | Body, query or file fails validation (including upload too large or of a disallowed type)                                                                                                                |
| 401    | `UNAUTHORIZED`          | No or expired session                                                                                                                                                                                    |
| 403    | `FORBIDDEN`             | Not a member of the workspace, role does not allow the action, or plan does not include the feature                                                                                                             |
| 404    | `NOT_FOUND`             | Resource does not exist in the active workspace                                                                                                                                                          |
| 409    | `CONFLICT`              | Duplicate (e.g. email already registered, attribute name taken), dependent rows exist, or invalid state. `message` gives the reason (e.g. "Cannot delete design: attached to 2 certificate template(s)") |
| 422    | `UNPROCESSABLE_ENTITY`  | Plan quota exhausted (e.g. certificate usage)                                                                                                                                                            |
| 429    | `TOO_MANY_REQUESTS`     | Rate limited (`rate-limit` middleware)                                                                                                                                                                   |
| 500    | `INTERNAL_SERVER_ERROR` | Unexpected error. In production the message is generic; no stack traces or SQL are returned                                                                                                              |

Errors returned directly by the raw better-auth handler (`/v1/api/auth/*`) use better-auth's own `{ "code", "message" }` body.

### Idempotency

`POST` endpoints that issue certificates or send email accept an `Idempotency-Key` header. Repeating a request with the same key returns the original result without repeating the side effect.

### Asynchronous jobs

Long operations (bulk issuance, bulk email, exports) are put on an SQS queue and return `202 Accepted` with a job:

```json
{ "jobId": "<uuid>", "status": "queued" }
```

`status` is one of `queued`, `running`, `succeeded`, `failed`. Poll with the resource's job endpoint.

---

## Data models

All entity models include `createdAt` and `updatedAt` timestamps. Deleted (archived) rows are never returned.

### User

```json
{
	"id": "<uuid>",
	"name": "Amlan",
	"email": "amlan@example.com",
	"createdAt": "2026-11-30T09:00:00Z"
}
```

### Workspace

```json
{
	"id": "<uuid>",
	"name": "amlan's work",
	"plan": "free",
	"role": "owner",
	"supportEmail": null
}
```

| Field          | Type                           | Notes                                   |
| -------------- | ------------------------------ | --------------------------------------- |
| `id`           | uuid                           |                                         |
| `name`         | string                         | Used for the `[issuer.name]` attribute. |
| `supportEmail` | string \| null                 | Used for `[issuer.support_email]`.      |
| `plan`         | `free` \| `pro` \| `business`  |                                         |
| `role`         | `owner` \| `admin` \| `member` | Caller's role in this workspace.        |

### Design

A design template. `document` is serializable JSON and is the single source the renderer uses on client and server.

```json
{
	"id": "<uuid>",
	"name": "My design #1",
	"kind": "certificate",
	"isPrivate": false,
	"document": { "schemaVersion": 1, "page": {}, "elements": [] },
	"thumbnailUrl": "https://…/thumb.png",
	"usedInTemplateCount": 1,
	"createdAt": "…",
	"updatedAt": "…"
}
```

| Field                       | Type                                                                                      | Notes                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `kind`                      | `badge` \| `certificate` \| `transcript` \| `training_record` \| `assessment` \| `letter` |                                                       |
| `isPrivate`                 | boolean                                                                                   | Private designs are visible only to their creator and to workspace owners/admins (`design: viewPrivate`). Private designs can't be attached to certificate templates. |
| `document.schemaVersion`    | integer                                                                                   | Server migrates older versions on read.               |
| `document.page.size`        | `a4` \| `letter`                                                                          |                                                       |
| `document.page.orientation` | `landscape` \| `portrait`                                                                 |                                                       |
| `document.customAttributes` | Attribute[]                                                                               | Custom attributes the design defined (see Attribute). |
| `document.elements`         | Element[]                                                                                 | Paint order: last is on top.                          |

#### Element

Coordinates and sizes are in logical page pixels at 96 DPI (A4 portrait = 794 × 1123), independent of zoom.

Common fields: `id` (client-generated string, unique within the document), `kind`, `x`, `y`, `width`, `rotation` (degrees), `isLocked` (boolean).

| `kind`  | Extra fields                                                                                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `image` | `assetId` (upload UUID or element-catalog asset id), `name`, `height`                                                                                                          |
| `text`  | `text` (may contain attribute placeholders), `fontSize`, `fontWeight`, `fontFamily` (`sans` \| `serif` \| `script`), `isUppercase`, `isItalic`, `letterSpacing`, `color` (hex) |
| `qr`    | `source` (`verification` \| `custom`), `value` (URL or `[certificate.verification_url]`), `color` (hex). Square: height = width.                                               |

### Attribute

A dynamic value a design shows through a placeholder.

```json
{
	"placeholder": "[recipient.name]",
	"label": "Recipient Name",
	"group": "recipient",
	"type": "text",
	"scope": "certificate",
	"dateFormat": null,
	"isCustom": false
}
```

| Field        | Type                                                                           | Notes                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `group`      | `recipient` \| `certificate` \| `issuer` \| `certificate_template` \| `custom` |                                                                                                                                |
| `type`       | `text` \| `date` \| `email`                                                    |                                                                                                                                |
| `scope`      | `certificate` \| `fixed`                                                       | `certificate`: differs per issued certificate (entered at issuance). `fixed`: resolved from workspace or certificate template. |
| `dateFormat` | string \| null                                                                 | For `date` attributes, e.g. `YYYY-MM-DD`, `DD MMM YYYY`.                                                                       |

Built-in attributes:

| Placeholder                          | Label                            | Group                | Type  | Scope       | Source                                    |
| ------------------------------------ | -------------------------------- | -------------------- | ----- | ----------- | ----------------------------------------- |
| `[recipient.name]`                   | Recipient Name                   | recipient            | text  | certificate | Issuance row                              |
| `[recipient.email]`                  | Recipient Email                  | recipient            | email | certificate | Issuance row                              |
| `[certificate.uuid]`                 | Certificate ID                   | certificate          | text  | certificate | Certificate `code` (16-char alphanumeric) |
| `[certificate.issued_on]`            | Issue Date                       | certificate          | date  | certificate | Issuance                                  |
| `[certificate.expires_on]`           | Expiry Date                      | certificate          | date  | certificate | Issuance row or template default          |
| `[certificate.verification_url]`     | Verification URL                 | certificate          | text  | certificate | Generated from `code`                     |
| `[issuer.name]`                      | Issuer Name                      | issuer               | text  | fixed       | Workspace `name`                          |
| `[issuer.support_email]`             | Issuer Support Email             | issuer               | email | fixed       | Workspace `supportEmail`                  |
| `[certificate_template.name]`        | Certificate Template Name        | certificate_template | text  | fixed       | Certificate template                      |
| `[certificate_template.description]` | Certificate Template Description | certificate_template | text  | fixed       | Certificate template                      |

Custom attributes use `[custom.<key>]`, where `<key>` is the label in `snake_case`.

### Upload

```json
{
	"id": "<uuid>",
	"name": "logo.png",
	"url": "https://…",
	"mimeType": "image/png",
	"width": 512,
	"height": 512,
	"sizeBytes": 48211,
	"createdAt": "…"
}
```

### Certificate template

```json
{
	"id": "<uuid>",
	"name": "The AI Notes",
	"description": "A hands-on programme…",
	"type": "course",
	"level": "intermediate",
	"format": "online",
	"duration": { "value": 12, "unit": "hours" },
	"skills": ["Note-taking", "Prompting"],
	"designIds": ["<uuid>"],
	"designs": [{ "id": "<uuid>", "name": "My design #1", "thumbnailUrl": "…" }],
	"issuedCount": 0,
	"createdAt": "…",
	"updatedAt": "…"
}
```

| Field           | Values                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `type`          | `achievement` \| `event` \| `certification` \| `conference` \| `course` \| `membership` \| `license` \| `program` \| null |
| `level`         | `introductory` \| `foundational` \| `intermediate` \| `advanced` \| `professional` \| null                                |
| `format`        | `online` \| `offline` \| `hybrid` \| null                                                                                 |
| `duration.unit` | `minutes` \| `hours` \| `days` \| `weeks` \| `months` \| `years`                                                          |

### Certificate

```json
{
	"id": "<uuid>",
	"code": "7K2QX9M4A1BZ0P3R",
	"recipient": { "id": "<uuid>", "name": "Ishaan Gupta", "email": "ishaan.gupta@example.com" },
	"name": "Ishaan Gupta",
	"certificateTemplate": { "id": "<uuid>", "name": "test-certificate" },
	"designId": "<uuid>",
	"attributes": { "[custom.course_level]": "Advanced" },
	"status": "issued",
	"engagement": {
		"isEmailed": true,
		"isViewed": true,
		"isShared": false,
		"isAddedToProfile": false
	},
	"email": { "status": "sent", "isOpened": true },
	"issueDate": "2026-11-28",
	"expirationDate": "2027-11-28",
	"scheduledAt": null,
	"verificationUrl": "https://…/verify/7K2QX9M4A1BZ0P3R",
	"createdAt": "…",
	"updatedAt": "…"
}
```

| Field          | Values / notes                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| `code`         | Public 16-character certificate code. Unique, immutable.                                                 |
| `name`         | Recipient name as printed on this certificate. Fixed at issuance; not synced from the recipient profile. |
| `status`       | `draft` \| `scheduled` \| `issued` \| `expired`                                                          |
| `email.status` | `not_sent` \| `sent` \| `bounced`                                                                        |
| `attributes`   | Values for custom attributes used by the design.                                                         |

### Recipient

Created automatically when the first certificate is issued to a new email. Identified by email (case-insensitive) within a workspace (`unique(email, workspaceId)`).

```json
{
	"id": "<uuid>",
	"name": "Ishaan Gupta",
	"email": "ishaan.gupta@example.com",
	"certificateCount": 2,
	"lastCertifiedAt": "2026-11-28T10:00:00Z",
	"createdAt": "…"
}
```

---

## 1. Authentication

Thin routes in front of **better-auth** (email + password). Each calls better-auth on the server (`auth.api.*`), passes its session cookie through, and returns our response shape and standard errors. better-auth's own handler is also mounted at `/v1/api/auth/*` for flows added later (password reset, OAuth), but the frontend uses only the routes below.

### `POST /v1/auth/sign-up`

Creates a user and their first workspace (the user is its `owner`), then starts a session whose active workspace is that workspace.

Body:

| Field      | Type   | Rules                                   |
| ---------- | ------ | --------------------------------------- |
| `name`     | string | Required, 1–100 chars                   |
| `email`    | string | Required, valid email, stored lowercase |
| `password` | string | Required, 8–128 chars                   |

`201` → `{ "user": User, "workspace": Workspace }` and session cookie.
Errors: `400`, `409` (email already registered).

### `POST /v1/auth/sign-in`

Body: `{ "email": string, "password": string }`

`200` → `{ "user": User, "workspaces": Workspace[] }` and session cookie.
Errors: `400`, `401` (wrong email or password; same message for both).

### `POST /v1/auth/sign-out`

Ends the session and clears the cookie. Succeeds even when not signed in. `204`.

### `POST /v1/auth/change-password`

Body: `{ "currentPassword", "newPassword" (8–128) }`. Signs the user out everywhere, **including this session** (the cookie is cleared), so they sign in again with the new password. `204`. Errors: `400` (wrong current password).

### `GET /v1/auth/me`

Current user, their workspaces and the session's active workspace (used on app load).

`200`:

```json
{
  "user": User,
  "workspaces": [Workspace],
  "activeWorkspaceId": "<uuid>"
}
```

Errors: `401`.

---

## 2. Workspace

### `GET /v1/workspaces`

Workspaces the user belongs to (team switcher). `200` → `{ "data": Workspace[] }`.

### `POST /v1/workspaces/{workspaceId}/activate`

Sets the session's active workspace. `200` → `Workspace`. Errors: `403` (not a member), `404`.

### `GET /v1/workspace`

Active workspace. `200` → `Workspace`.

### `PATCH /v1/workspace`

Body (all optional): `{ "name": string, "supportEmail": string | null }`. `200` → `Workspace`. Errors: `400`, `403`.

### `GET /v1/workspace/usage`

Sidebar usage meter.

`200`:

```json
{
	"certificates": { "used": 0, "limit": 250, "period": "year", "resetsAt": "2027-01-01T00:00:00Z" },
	"plan": "free"
}
```

`certificates.limit` is `null` when the plan has no limit. Usage counts certificates issued in the current calendar year (UTC).

### `GET /v1/workspace/onboarding`

"Getting Started" progress.

`200`:

```json
{
	"percentComplete": 33,
	"steps": [
		{ "id": "create_design", "label": "Create a design", "isDone": true },
		{
			"id": "create_certificate_template",
			"label": "Create a certificate template",
			"isDone": false
		},
		{ "id": "issue_certificate", "label": "Issue your first certificate", "isDone": false }
	]
}
```

---

### Permissions (owner only)

Switchable permissions; today only `certificate.export` (bulk export, single PDF/PNG download, Export History re-download). Resolution: person's exception → role setting → default (on for every role). The owner always has everything. Changes publish a `permissions.changed` live event. `GET /v1/auth/me` returns the caller's values as `permissions`.

- `GET /v1/workspace/permissions` → `{ permissions: [{ key, label, description }], roles: { owner|admin|member|designer: { "certificate.export": bool } }, members: [{ userId, overrides }] }`
- `PUT /v1/workspace/permissions/roles/{role}` (admin \| member \| designer), body `{ "certificate.export": bool }` → same shape.
- `PUT /v1/workspace/permissions/members/{userId}`, body `{ "certificate.export": true | false | null }` (`null` = follow role) → same shape. `400` for the owner, `404` if not a member.

Blocked callers get `403` from the export/download endpoints.

### Team members

No invitation emails: an owner creates the teammate's account and shares the sign-in details. Accounts created this way get no personal workspace, so they sign in straight into this one. Roles: one `owner`, plus `admin` / `member` (see RBAC).

#### `GET /v1/workspace/members`

Everyone in the active workspace (all roles). `200` → `{ "data": [{ "userId", "name", "email", "role", "joinedAt" }] }`, owners first.

#### `POST /v1/workspace/members`

Owners only. Body: `{ "name", "email", "password" (8–128), "role": "admin" | "member" }`. Creates the account; if the email already has one, that account is added and its password is left unchanged. `201` → `{ "member", "accountCreated": boolean }`. Errors: `409` (already in the workspace).

#### `PATCH /v1/workspace/members/{userId}`

Owners only. Body: `{ "role": "admin" | "member" }`. `200` → member. Errors: `409` (the owner, or yourself).

#### `DELETE /v1/workspace/members/{userId}`

Owners only. Removes them from the workspace (their account and what they created stay). `204`. Errors: `409` (the owner, or yourself).

---

## 2b. Live updates

### `GET /v1/events`

Server-Sent Events for the active workspace (session cookie; `EventSource(url, { withCredentials: true })`). Sends `event: ready` on connect, then one event per change; a comment line every 25 s keeps it open. Delivered across server instances through Redis pub/sub. Reconnect after switching workspace; events missed while disconnected are not replayed (refetch on reconnect).

- `certificates.changed`: `{ reason: "issued" | "submitted_for_approval" | "approved" | "rejected" | "resubmitted" | "deleted", count, actorId, issuanceId? }`
- `issuance.progress`: `{ issuanceId, status: "running" | "succeeded" | "failed", processed, total }`

Payloads carry ids and counts only; clients refetch what they display.

---

## 3. Dashboard

### `GET /v1/dashboard/stats`

"Issuing Overview" cards and the delivery-summary chart in one request. Window: the current month and the 11 before it (UTC). Cached for 60 s; cleared when certificates change.

`200`:

```json
{
	"from": "2026-01-01",
	"to": "2026-12-01",
	"issued": 12,
	"downloaded": 3,
	"months": [{ "periodStart": "2026-12-01", "issued": 12, "downloaded": 3 }]
}
```

- `issued`: certificates whose `issuedAt` falls in the window (pending and rejected ones aren't issued; deleted ones still count).
- `downloaded`: certificates a recipient downloaded from the public page (`GET /v1/public/certificates/{code}/download`), each counted once per window (once per month in `months`). Staff downloads and exports don't count. Logged in `certificate_event`.

**Planned (not built):** `viewed` and `shared` (record from the public page as more `certificate_event` types) and email `opened` (v2, needs sending emails). The separate `GET /v1/dashboard/delivery-summary` was folded into `months` above.

### `GET /v1/dashboard/value-delivered`

"Value Delivered" carousel.

`200`:

```json
{
	"co2PreventedKg": 0.75,
	"timeSavedHours": 6,
	"professionalIssuersPercent": 94,
	"viewsPerShare": 2.42,
	"leads": { "isLocked": true, "count": null }
}
```

`leads.isLocked` is `true` when the plan does not include lead tracking.

### Recent Certificates

Uses `GET /v1/certificates?sort=-createdAt&limit=10` (see §9).

---

## 4. Design templates

### `GET /v1/designs`

Query: list params plus filters:

| Filter                         | Values                |
| ------------------------------ | --------------------- |
| `kind`, `kindNot`              | Design `kind`         |
| `createdAtFrom`, `createdAtTo` | Dates                 |
| `usedInTemplate`               | `"true"` \| `"false"` |

Sort fields: `createdAt`, `name`.

`200` → paginated list of Design **without** `document`, plus `page` (`{ "size", "orientation" }`, copied from `document.page`) so lists can show the format.

### `POST /v1/designs`

Body:

| Field                   | Type            | Rules                                                                                 |
| ----------------------- | --------------- | ------------------------------------------------------------------------------------- |
| `name`                  | string          | Required, 1–120 chars                                                                 |
| `kind`                  | Design kind     | Required                                                                              |
| `document`              | Design document | Required unless `fromGalleryTemplateId` is set; validated against the document schema |
| `fromGalleryTemplateId` | string          | Optional; start from a gallery template instead of `document`                         |

`201` → Design. Errors: `400`.

### `GET /v1/designs/{id}`

`200` → Design with `document`. Errors: `404`.

### `PATCH /v1/designs/{id}`

Body (all optional): `name`, `kind`, `document`, `isPrivate`.

`200` → Design. Errors: `400`, `404`, `409` (making private a design that certificate templates use: detach it first).

Changing a design does not change certificates already issued with it.

### `DELETE /v1/designs/{id}`

Archives the design. `204`. Errors: `404`, `409` (design is attached to a certificate template; detach first).

### `POST /v1/designs/{id}/duplicate`

Body: `{ "name": string }` (optional; default "Copy of …"). `201` → Design.

### `POST /v1/designs/{id}/render`

Renders the design with sample or supplied values. Used for thumbnails and the editor's preview at export quality.

Body:

```json
{
	"document": {},
	"values": { "[recipient.name]": "Johnathan Alexander" },
	"format": "png",
	"dpi": 300
}
```

`document` is optional (defaults to the saved one, so unsaved edits can be previewed). `format`: `png` \| `pdf`. `dpi`: `96` \| `150` \| `300`.

`200` → binary file (`image/png` or `application/pdf`). Errors: `400`, `404`.

---

## 5. Design editor assets

### Gallery templates (Templates panel, "Choose design" dialog)

Gallery content is global (not workspace-scoped). Requires a signed-in user; no workspace permission is checked.

#### `GET /v1/gallery/categories`

`200` → `{ "data": [{ "id": "completion", "label": "Completion" }, …] }`
(Course, CPD, Completion, Participation, Webinar, Training, Recognition, Achievement.)

#### `GET /v1/gallery/templates`

Query: `category`, `orientation` (`landscape` \| `portrait`), `limit` (1–100, default 100), `offset`. Ordered by the gallery's display order.

`200` → paginated list of `{ "id", "name", "category", "orientation", "document" }`. Documents are included (a few KB each) so clients render thumbnails live; there is no `thumbnailUrl`. Cached for 1 hour (`X-Cache-Status`).

#### `GET /v1/gallery/templates/{id}`

`200` → `{ "id", "name", "category", "orientation", "document" }`. Errors: `404`.

Gallery content is managed by the `seed:gallery` script (templates in `src/drizzle/seed/gallery`), not through the API.

#### Built-in assets

Image elements in gallery templates (and designs started from them) use `assetId: "builtin:<name>"`. Clients resolve the URL themselves as `<assets base URL>/builtin/<name>.svg`; documents never contain image data. The files live in the private assets bucket (uploaded by `seed:gallery`) and are served by:

#### `GET /v1/public/assets/builtin/{file}`

Public (no session). `file` is `<name>.svg` (kebab-case). Reads the object from the private bucket with the server's credentials, caches it in Redis for 1 hour, and returns `200 image/svg+xml` with `Cache-Control: public, max-age=86400`, `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `X-Content-Type-Options: nosniff`. Errors: `400` (invalid name), `404`.

The assets base URL (`ASSETS_CDN_URL` / `VITE_ASSETS_URL`) is `<API URL>/v1/public/assets` until a CDN such as CloudFront is put in front of the bucket.

### Uploads (Uploads panel)

#### `POST /v1/uploads`

`multipart/form-data` with field `file`. Stored in S3.

Rules:

- Types: `image/svg+xml`, `image/png`, `image/jpeg`. Type is checked against the file's leading bytes, not only the declared type.
- Max size: 2 MB.
- SVGs are sanitized (scripts, event handlers and external references removed).
- The server generates the stored file name; the client file name is kept only as `name`.

`201` → Upload. Errors: `400` (invalid, too large or disallowed type).

#### `GET /v1/uploads`

"All Used" list. Query: list params. `200` → paginated list of Upload, newest first.

#### `DELETE /v1/uploads/{id}`

`204`. Errors: `404`, `409` (used in a saved design).

### Element catalog (Elements panel)

Catalog content is global (not workspace-scoped).

#### `GET /v1/elements/categories`

`200`:

```json
{
  "data": [
    { "id": "shapes", "label": "Shapes", "previewItems": [ElementAsset] },
    { "id": "graphics", "label": "Graphics", "previewItems": [ElementAsset] },
    { "id": "ribbons", "label": "Ribbons", "previewItems": [ElementAsset] },
    { "id": "bases", "label": "Bases", "previewItems": [ElementAsset] }
  ]
}
```

`previewItems` holds the first items shown in each strip.

#### `GET /v1/elements`

"Show All" for a category. Query: `category` (required), list params.

`200` → paginated list of ElementAsset:

```json
{
	"id": "star-row",
	"label": "Row of five stars",
	"category": "graphics",
	"url": "https://…/star-row.svg",
	"width": 200,
	"height": 40
}
```

---

## 6. Attributes

### `GET /v1/attributes`

Built-in plus workspace custom attributes (Attributes panel).

`200` → `{ "data": Attribute[] }`, grouped by `group` in the order: recipient, certificate, issuer, certificate_template, custom.

### `POST /v1/attributes`

Creates a custom attribute ("Add Custom Attribute").

Body: `{ "label": string }` (1–60 chars; must contain a letter or digit).

`201` → Attribute with `placeholder` `[custom.<key>]`. Errors: `400`, `409` (label or key already exists in the workspace).

### `PATCH /v1/attributes/{placeholder}`

`placeholder` URL-encoded. Body (all optional):

| Field        | Applies to        | Notes                                           |
| ------------ | ----------------- | ----------------------------------------------- |
| `label`      | custom            | Renaming keeps the placeholder key.             |
| `dateFormat` | `date` attributes | Format used when rendering issued certificates. |

`200` → Attribute. Errors: `400`, `404`, `409`.

### `DELETE /v1/attributes/{placeholder}`

Custom attributes only. `204`. Errors: `404`, `409` (used by a design or an unissued certificate).

---

## 7. Certificate templates

### `GET /v1/certificate-templates`

Query: list params plus:

| Filter                         | Values      |
| ------------------------------ | ----------- |
| `createdAtFrom`, `createdAtTo` | Dates       |
| `designId`, `designIdNot`      | Design UUIDs, comma-separated: uses any / none of them |

Sort fields: `createdAt`, `name`. `search` matches the name.

`200` → paginated list of Certificate template (with `designs`). Cached (`X-Cache-Status`).

### `POST /v1/certificate-templates`

Body:

| Field                     | Type                          | Rules                                              |
| ------------------------- | ----------------------------- | -------------------------------------------------- |
| `name`                    | string                        | Required, 1–120 chars; unique within the workspace (case-insensitive, among templates not deleted) |
| `designIds`               | uuid[]                        | 1–20 designs, in display order (duplicates ignored); none may be private |
| `type`, `level`, `format` | enums                         | Optional                                           |
| `duration`                | `{ value: number ≥ 0, unit }` | Optional                                           |
| `description`             | string \| null               | Optional, ≤ 2000 chars; plain text; empty clears it |
| `skills`                  | string[]                      | Optional, each 1–50 chars (trimmed), ≤ 30 items    |

`201` → Certificate template. Errors: `400`, `404` (unknown design), `409` (name taken, or a design is private: make it public first).

### `GET /v1/certificate-templates/{id}`

`200` → Certificate template. Errors: `404`.

### `PATCH /v1/certificate-templates/{id}`

Body: any field from create (at least one). `designIds` replaces the attached designs; `type`, `level`, `format`, `duration` and `description` accept `null` to clear. `200` → Certificate template. Errors: `400`, `404`, `409`.

### `DELETE /v1/certificate-templates/{id}`

Archives the template; its designs are kept (and no longer count as used). Owners and admins only. `204`. Errors: `403`, `404`, `409` (has issued certificates; enforced once certificates exist).

### `POST /v1/certificate-templates/{id}/copy`

Copies the details and designs. Body: `{ "name": string }` (optional; default `Copy of <name>`, then `Copy of <name> (2)`, … if taken). `201` → Certificate template. Errors: `404`, `409` (given name taken).

### `PUT /v1/certificate-templates/{id}/designs`

Attach/detach designs ("Attach design" dialog). Body: `{ "designIds": uuid[] }` (≥ 1). Private designs can't be attached (`409`: make it public first). `200` → Certificate template.

### `GET /v1/certificate-templates/options`

Enum values for the template form.

`200` → `{ "types": Option[], "levels": Option[], "formats": Option[], "durationUnits": Option[] }`, where `Option` is `{ "value": "course", "label": "Course" }`.

Permissions: members can view, create, edit and copy templates; owners and admins can also delete. `issuedCount` is `0` until certificates (§9) exist.

---

## 8. Issuance

Flow: choose a certificate template and method → add recipients (manually, or upload and map a spreadsheet) → preview → issue.

**Built so far:** manual and spreadsheet issuance end to end. Scheduling (`scheduledAt`) and sending emails are not built yet. Issuing runs as a background job inside the API process (an `issuance_job` row); it moves to an SQS worker later without changing the API.

### `POST /v1/issuances`

Starts a draft issuance.

Body:

| Field                   | Type                      | Rules                                                                            |
| ----------------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `certificateTemplateId` | uuid                      | Required                                                                         |
| `designId`              | uuid                      | Optional; defaults to the template's first design                                |
| `method`                | `manual` \| `spreadsheet` | Required                                                                         |
| `hasConsent`            | boolean                   | Must be `true` ("I have the right to use the personal data of these recipients") |

`201` → Issuance:

```json
{
	"id": "<uuid>",
	"certificateTemplateId": "<uuid>",
	"designId": "<uuid>",
	"method": "manual",
	"status": "draft",
	"columns": [
		{
			"id": "<uuid>",
			"title": "Recipient Name",
			"attribute": "[recipient.name]",
			"isRequired": true
		},
		{
			"id": "<uuid>",
			"title": "Recipient Email",
			"attribute": "[recipient.email]",
			"isRequired": true
		}
	],
	"rowCount": 0,
	"validRowCount": 0,
	"createdAt": "…"
}
```

`columns` starts with recipient name and email (required), plus every other attribute the design shows (`[certificate.expires_on]`, custom attributes; custom `certificate`-scope ones are required).

The response also has `availableAttributes`: `[{ "placeholder", "label", "type", "isRequired" }]`, the attributes a column can be mapped to.

`status`: `draft` \| `scheduled` \| `issuing` \| `completed` \| `failed`.

### `GET /v1/issuances/{id}`

`200` → Issuance.

### `DELETE /v1/issuances/{id}`

Discards a draft. `204`. Errors: `409` (already issuing or completed).

### Spreadsheet

The browser parses the file (CSV or XLSX; first non-blank row = headers) and sends the cells as JSON. The downloadable template (`Recipient Name,Recipient Email`) is built in the browser. Mapping then happens in the same column table as manual issuance: each column's attribute can be changed with `PATCH …/columns/{columnId}`.

#### `POST /v1/issuances/{id}/import`

Replaces the draft's columns and rows. Body:

```json
{
	"headers": ["Full Name", "E-mail", "Notes"],
	"rows": [["Ishaan Gupta", "ishaan@example.com", "VIP"]]
}
```

Max 50 columns, 5,000 rows, 1,000 characters per cell; blank rows are dropped. Each header becomes a column mapped to the attribute it names (its label, placeholder or a common alias such as `Name`, `Full Name`, `Email`, `Expiry Date`), else skipped (`attribute: null`). Imported columns are not locked (`isRequired: false`); a required attribute no column maps to shows up as an error on every row until one does.

`200` → Issuance. Errors: `400`, `404`, `409` (not a draft).

### Columns (manual table)

#### `POST /v1/issuances/{id}/columns`

Body: `{ "title": string, "attribute": string | null }`. `201` → Column. Errors: `400` (unknown attribute), `409` (attribute already mapped to another column, or not a draft).

#### `PATCH /v1/issuances/{id}/columns/{columnId}`

Body: `{ "title"?: string, "attribute"?: string | null }`. `200` → Column. Required columns can't be remapped (`409`). Remapping re-validates every row.

#### `DELETE /v1/issuances/{id}/columns/{columnId}`

Required columns cannot be deleted. `204`. Errors: `409`.

### Rows (recipients in the issuance)

#### `GET /v1/issuances/{id}/rows`

Query: list params; `validity` (`valid` \| `invalid`).

`200` → paginated list of Row:

```json
{
	"id": "<uuid>",
	"values": { "[recipient.name]": "Ishaan Gupta", "[recipient.email]": "ishaan.gupta@example.com" },
	"errors": [{ "attribute": "[recipient.email]", "message": "Enter a valid email" }],
	"isValid": false
}
```

`errors` here is row data (per-cell validation results shown in the table), not an API error.

**`values` are keyed by column id** (not by attribute), so a cell keeps its value when its column is remapped or skipped. The server maps columns to attributes when validating and issuing.

#### `POST /v1/issuances/{id}/rows`

Body: `{ "rows": [{ "values": {} }] }` (1–500 rows per request; values keyed by column id, each ≤ 1000 chars). Each row is validated; invalid rows are stored with `errors`. Rows can only change while the issuance is a draft (`409`).

`201` → `{ "data": Row[] }`.

#### `PATCH /v1/issuances/{id}/rows/{rowId}`

Body: `{ "values": {} }` (partial). `200` → Row (re-validated).

#### `DELETE /v1/issuances/{id}/rows/{rowId}`

`204`.

Validation per row:

- `[recipient.name]`: required, 1–200 chars.
- `[recipient.email]`: required, valid email; duplicate emails within one issuance are flagged.
- `date` attributes: valid ISO date; `[certificate.expires_on]` must be after the issue date.
- Text values are treated as plain text (never rendered as HTML).

### Preview

#### `GET /v1/issuances/{id}/preview`

Query: `rowId` (optional; default first valid row), `format` (`png` \| `pdf`, default `png`).

`200` → rendered certificate for that row (server-side, headless Chromium; same fonts, QR codes and artwork as the editor). The certificate code is a fixed sample until issuing. `Cache-Control: no-store`. Errors: `404`, `409` (no valid rows).

### Issue

#### `POST /v1/issuances/{id}/issue`

Headers: `Idempotency-Key` (required).

Body:

| Field            | Type              | Notes                                              |
| ---------------- | ----------------- | -------------------------------------------------- |
| `issueDate`      | date              | Default today                                      |
| `expirationDate` | date \| null      | Applied to rows without their own value            |
| `scheduledAt`    | timestamp \| null | Issue later instead of now (EventBridge Scheduler) |
| `sendEmail`      | boolean           | Default `true`                                     |

Only valid rows are issued; invalid rows are reported and skipped. Rows are re-validated against `issueDate` first. The design document is frozen at this point, so later design edits never change these certificates. Issuing runs as a background job: it creates or reuses a Recipient per email, generates each certificate's UUID and 16-character `code`, and counts toward the workspace usage limit (re-checked per batch under a per-workspace lock). The job is idempotent per row. Repeating the `Idempotency-Key` returns the original `202`; a different key after issuing returns `409`. `sendEmail` is stored but no emails are sent: email is **v2** (see [Roadmap](#roadmap-v2)).

`202` → `{ "jobId": "<uuid>", "status": "queued", "issuableRowCount": 118, "skippedRowCount": 2 }`.
Errors: `400` (missing `Idempotency-Key`, or expiration not after the issue date), `409` (not a draft, or no valid rows), `422` (`UNPROCESSABLE_ENTITY`: would exceed the plan's certificate usage).

#### `GET /v1/issuances/{id}/job`

`200`:

```json
{ "status": "running", "total": 118, "processed": 40, "failed": 0, "errors": [] }
```

---

## 9. Certificates

### `GET /v1/certificates`

"All Certificates", dashboard "Recent Certificates", recipient profile.

**Built so far:** `GET /v1/certificates` (search; `certificateTemplateId`, `status`, `issueDateFrom/To`, `recipientId` filters, with `…Not` for template and status) `GET /v1/certificates/{id}`, `DELETE /v1/certificates/{id}` and `POST /v1/certificates/bulk-delete` (owners and admins; archived certificates still count toward plan usage), `GET /v1/certificates/{id}/download`, and `POST /v1/certificates/bulk-export` (body `{ ids, format: "csv" | "json" | "pdf" | "png" }`; PDF/PNG come as a ZIP, max 100; runs in the request and keeps a copy in Export History, §11). `expired` is derived (issued, past `expirationDate`). Engagement and email fields are `false` / `not_sent` until tracking and emails exist. The other endpoints in this section are not built yet.

Query: list params (`search` matches recipient name, email and certificate `code`) plus:

| Filter                         | Values                                                             |
| ------------------------------ | ------------------------------------------------------------------ |
| `certificateTemplateId`        | Template UUID (Certificate Template › Name)                        |
| `status`                       | `draft` \| `scheduled` \| `issued` \| `expired`                    |
| `engagement`                   | `viewed` \| `not_viewed` \| `shared` \| `added_to_profile`         |
| `issueDateFrom`, `issueDateTo` | Dates                                                              |
| `expiration`                   | `next_30_days` \| `expired` \| `has_expiration` \| `no_expiration` |
| `scheduled`                    | `"true"` \| `"false"`                                              |
| `emailStatus`                  | `sent` \| `not_sent` \| `bounced`                                  |
| `emailEngagement`              | `opened` \| `not_opened`                                           |
| `recipientId`                  | Recipient UUID                                                     |

Every value filter also has a `<field>Not` variant. Sort fields: `createdAt`, `issueDate`, `name`.

`200` → paginated list of Certificate.

### `GET /v1/certificates/{id}`

`200` → Certificate. Errors: `404`.

### `PATCH /v1/certificates/{id}`

Information tab "Save".

Body (all optional):

| Field            | Type         | Rules                                                                                 |
| ---------------- | ------------ | ------------------------------------------------------------------------------------- |
| `name`           | string       | 1–200 chars                                                                           |
| `email`          | string       | Valid email. Moves the certificate to the recipient with that email (created if new). |
| `issueDate`      | date         |                                                                                       |
| `expirationDate` | date \| null | Must be after `issueDate`                                                             |
| `attributes`     | object       | Custom attribute values                                                               |

For a `draft` or `scheduled` certificate the change applies in place. For an `issued` certificate the server re-issues: it records the change in history and re-renders the certificate with the same `id` and `code`. The previous version stays in history.

`200` → Certificate. Errors: `400`, `404`.

### `DELETE /v1/certificates/{id}`

Archives the certificate; it disappears from lists and its public verification page stops working. `204`.

### `POST /v1/certificates/{id}/issue`

Issues a `draft` certificate. Headers: `Idempotency-Key`. Body: `{ "sendEmail": boolean }` (default `true`).

`200` → Certificate. Errors: `409` (not a draft), `422` (plan certificate usage exhausted).

### `POST /v1/certificates/{id}/resend-email`

**v2.** Not in v1 (see [Roadmap](#roadmap-v2)).

Headers: `Idempotency-Key`. `202` → `{ "status": "queued" }`. Errors: `409` (not issued).

### `GET /v1/certificates/{id}/download`

Export a single certificate.

Query: `format` (`pdf` \| `png`, default `pdf`), `dpi` (`150` \| `300`, default `300`).

`200` → binary file with `Content-Disposition: attachment`.

### `GET /v1/certificates/{id}/recipient-view`

"Recipient View": the link the recipient receives.

`200` → `{ "url": "https://…/c/7K2QX9M4A1BZ0P3R" }`.

### `GET /v1/certificates/{id}/history`

History tab. Query: list params.

`200` → paginated list of:

```json
{
	"id": "<uuid>",
	"type": "issued",
	"actor": { "id": "<uuid>", "name": "Amlan" },
	"changes": [{ "field": "name", "from": "…", "to": "…" }],
	"occurredAt": "…"
}
```

`type`: `created` \| `updated` \| `scheduled` \| `issued` \| `reissued` \| `email_sent` \| `email_bounced` \| `deleted`.

### `GET /v1/certificates/{id}/engagement`

Engagement tab.

`200`:

```json
{
	"views": 12,
	"downloads": 3,
	"shares": { "linkedin": 1, "twitter": 0, "facebook": 0, "link": 2 },
	"addedToProfile": false,
	"events": [{ "type": "viewed", "channel": null, "occurredAt": "…" }]
}
```

### Approval

Certificates issued by an **owner** are issued directly. Certificates issued by an **admin or member** are created as `pending_approval` (the issuance has `requiresApproval: true`, and so does the issue response); an owner approves them (→ `issued`, `issuedAt` set) or rejects them (→ `rejected`, optional reason). Rejected certificates can be sent back (→ `pending_approval`). Pending and rejected certificates have no public verification page.

Every certificate counts toward the plan's yearly usage when it is created, whatever happens to it later (pending, rejected or deleted ones included).

Certificates carry `review: { reviewedAt, rejectionReason }`. All four endpoints take `{ "ids": uuid[] }` (1–1000) and return `{ "updated": number, "skipped": number }`; certificates in the wrong status are skipped.

#### `POST /v1/certificates/bulk-approve`

Owners only. `pending_approval` or `rejected` → `issued`. A certificate that was issued before (rejected after issuing) keeps its original `issuedAt`.

#### `POST /v1/certificates/bulk-reject`

Owners only. Body adds optional `reason` (≤ 500 chars). `pending_approval` or `issued` → `rejected`. Rejecting an issued certificate takes its verification page offline.

#### `POST /v1/certificates/bulk-submit`

Any role. `rejected` → `pending_approval` (clears the reason).

#### `POST /v1/certificates/bulk-unapprove`

Owners only. `issued` → `pending_approval` (clears `issuedAt`); undoes an approval. The verification page goes offline.

### Bulk actions (table selection)

#### `POST /v1/certificates/bulk-delete`

Body: `{ "ids": uuid[] }` (1–1000). Archives each certificate. `200` → `{ "deleted": 10 }`.

#### `POST /v1/certificates/bulk-resend-email`

Headers: `Idempotency-Key`. Body: `{ "ids": uuid[] }`. `202` → `{ "queued": 10, "skipped": 0 }`.

#### Export

`POST /v1/certificates/bulk-export` (built). Each export is kept in Export History, §11.

---

## 10. Recipients

**Built:** all endpoints below. Permissions: everyone views; owners and admins rename and delete (`recipient` in the RBAC matrix). Recipient `createdAt` = first issued; `lastCertifiedAt` = latest issued certificate (`null` if none issued yet); counts exclude deleted certificates. Issuing to a deleted recipient's email restores them. List filters on the recipient: `createdAtFrom`, `createdAtTo` (UTC dates, inclusive). List `sort`: `createdAt`, `name`, `lastCertifiedAt` (prefix `-` for descending; default `-createdAt`); certificate filters supported: `certificateTemplateId(Not)`, `status(Not)`, `issueDateFrom`, `issueDateTo` (a recipient matches when one live certificate matches all of them). Activity records only `downloaded` so far (viewed/shared later, `email_sent` is v2); each item is `{ id, type, format, occurredAt, certificate: { id, code, name, certificateTemplateName } }`.

### `GET /v1/recipients`

Query: list params (`search` matches name and email). Filters: the certificate filters from §9, matching recipients with **any** certificate that matches.

`200` → paginated list of Recipient.

### `GET /v1/recipients/{id}`

Profile header and stats.

`200` → Recipient plus `{ "issuerPortalUrl": string | null }`.

### `PATCH /v1/recipients/{id}`

Body: `{ "name": string }` (1–200 chars). Email cannot be changed (it identifies the recipient). Renaming does not change names on issued certificates.

`200` → Recipient. Errors: `400`, `404`.

### `DELETE /v1/recipients/{id}`

Archives the recipient **and all their certificates** (their public verification pages stop working). `204`.

### `POST /v1/recipients/bulk-delete`

Body: `{ "ids": uuid[] }` (1–1000). Same effect as single delete. `200` → `{ "deletedRecipients": 3, "deletedCertificates": 7 }`.

### `GET /v1/recipients/{id}/certificates`

Certificates tab. Same query and response as `GET /v1/certificates` scoped to the recipient.

### `GET /v1/recipients/{id}/activity`

Activity tab.

Query: list params, `type` (`email_sent` (v2) \| `viewed` \| `downloaded` \| `shared` \| `added_to_profile`), `from`, `to`.

`200` → paginated list of `{ "id", "type", "certificateId", "channel", "occurredAt" }`.

---

## 11. Exports

Export History (Settings › User › Export History). Each person sees **only their own** exports in the active workspace. All roles have `export: view`.

**Built so far:** exports are instant. `POST /v1/certificates/bulk-export` still returns the file in the response, and also keeps a copy (private S3 key `exports/{workspaceId}/{exportId}/{fileName}`, a `data_export` row). Saving the copy never fails the download: if S3 or the insert fails, it is logged and the export just isn't listed. Exports are listed and downloadable for **14 days** (`EXPORT_RETENTION_DAYS`). Add an S3 lifecycle rule that expires the `exports/` prefix after 14 days, and make sure the CDN (`ASSETS_CDN_URL`) does not serve `exports/`.

**Planned:** background exports (`POST /v1/exports` with `ids` or `filters`, `202` + a live event when ready) to lift the 100-file limit on PDF/PNG ZIPs, and recipient exports.

### `GET /v1/exports`

Query: `limit` (1–100, default 20), `offset`, `sort` (`createdAt` \| `-createdAt`, default newest first).

`200` → paginated list of Export:

```json
{
	"id": "<uuid>",
	"resource": "certificates",
	"format": "pdf",
	"fileName": "certificates-pdf-2026-12-01.zip",
	"contentType": "application/zip",
	"sizeBytes": 107000,
	"itemCount": 12,
	"createdAt": "2026-12-01T16:51:00.000Z",
	"expiresAt": "2026-12-15T16:51:00.000Z"
}
```

`format`: `csv` / `json` are data files; `pdf` / `png` are a ZIP of rendered certificates (the UI shows these as "Files export (ZIP)").

### `GET /v1/exports/{id}/download`

`200` → the file as an attachment. `404` if it's someone else's export, expired, or missing from storage.

---

## 12. Analytics

All endpoints accept `from`, `to` (dates; default last 12 months) and `certificateTemplateId` (optional UUID).

### `GET /v1/analytics/summary`

`200` → `{ "issued", "emailed", "opened", "viewed", "shared", "downloaded", "addedToProfile" }` (counts).

### `GET /v1/analytics/engagement-breakdown`

"Recipient Engagement Breakdown".

`200`:

```json
{
	"data": [
		{ "channel": "download", "count": 25, "percent": 25 },
		{ "channel": "linkedin", "count": 40, "percent": 40 },
		{ "channel": "twitter", "count": 10, "percent": 10 },
		{ "channel": "facebook", "count": 25, "percent": 25 }
	]
}
```

### `GET /v1/analytics/top-promoters`

"Top Promoters". Query: `limit` (default 10, max 50).

`200` → `{ "data": [{ "recipientId": "<uuid>", "name": "…", "views": 185, "channels": ["linkedin", "twitter"] }] }`.

### `GET /v1/analytics/timeseries`

Query: `metric` (`issued` \| `opened` \| `shared` \| `viewed`), `interval` (`day` \| `week` \| `month`).

`200` → `{ "data": [{ "periodStart": "2026-11-01", "value": 0 }] }`.

---

## 13. Public (no authentication)

Rate limited per IP (Redis fixed window; set `TRUST_PROXY=true` behind Nginx so the client IP comes from `X-Forwarded-For`). Certificates are addressed by their public `code` (case-insensitive).

**Built so far:** `GET /v1/public/certificates/{code}`, `GET /v1/public/certificates/{code}/image` (150 dpi PNG for the page, `imageUrl`), and `GET /v1/public/certificates/{code}/download`. `revoked` isn't returned yet (deleted certificates are `404`). Events and email tracking are not built yet. Renders are cached in memory for 10 minutes.

### `GET /v1/public/certificates/{code}`

Verification page (target of the verification QR code and recipient link). Returns only what is needed to verify.

`200`:

```json
{
	"code": "7K2QX9M4A1BZ0P3R",
	"recipientName": "Ishaan Gupta",
	"issuerName": "test org",
	"certificateTemplateName": "The AI Notes",
	"issueDate": "2026-11-28",
	"expirationDate": "2027-11-28",
	"status": "valid",
	"certificateTemplateDescription": null,
	"imageUrl": "https://…/v1/public/certificates/7K2QX9M4A1BZ0P3R/image"
}
```

`status`: `valid` \| `expired` \| `revoked`. Recipient email and internal UUIDs are never returned.

Errors: `404` (unknown, archived, draft or scheduled certificate).

### `GET /v1/public/certificates/{code}/download`

Query: `format` (`pdf` \| `png`). `200` → binary file.

### `POST /v1/public/certificates/{code}/events`

Records recipient engagement from the public page (feeds dashboard, analytics and engagement).

Body: `{ "type": "viewed" | "downloaded" | "shared" | "added_to_profile", "channel": "linkedin" | "twitter" | "facebook" | "link" | null }`

`204`. Duplicate views from the same visitor within 30 minutes count once.

### `GET /v1/public/email/open/{token}`

**v2.** Not in v1 (see [Roadmap](#roadmap-v2)).

Email open tracking pixel. `200` → 1×1 transparent image.

---

## Roadmap: v2

Deferred to v2. Don't build these in v1. The frontend hides their UI (commented out with a `v2 (email):` marker; `grep -rn "v2 (email)" src` in the frontend finds every spot).

**Email (everything related to sending email):**

- Sending certificate emails on issue (`sendEmail` is accepted and stored, but nothing is sent).
- `POST /v1/certificates/{id}/resend-email` and bulk resend.
- Email delivery status on certificates (`email.status` stays `not_sent`, `email.isOpened` stays `false`), the "Email" filters (sent / not sent, opened / not opened) and the "Email sent" status icon.
- Open tracking: `GET /v1/public/email/open/{token}`, the email `opened` dashboard metric, `email_sent` recipient activity.
- Email templates (sidebar "Email Templates", the certificate template "Email Settings" tab), the "Emails" workflow and workspace email settings / custom sender.
- Team member invite emails (members are created directly in v1).

**Later (not scheduled):** workspace branding (logo, colors and footer on the public page, custom domain).

## Not covered

These sidebar sections have no screens yet, so they have no endpoints here: Email Templates, Forms, Integrations, Automations, Emails, Pathways, Settings (other than workspace basics), Billing/Upgrade.
