import { z } from "@hono/zod-openapi";

export const EventStreamSchema = z.string().openapi({
	description:
		"Server-Sent Events. `event: ready` once connected, then `event: <type>` with a JSON `data` line per change (`certificates.changed`, `activity.created`, `issuance.progress`, `permissions.changed`). Comment lines keep the connection alive.",
	example:
		'event: certificates.changed\ndata: {"type":"certificates.changed","reason":"approved","count":3,"actorId":"…","at":"…"}\n\n',
});
