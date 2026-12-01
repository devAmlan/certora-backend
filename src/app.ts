import { httpInstrumentationMiddleware } from "@hono/otel";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { prettyJSON } from "hono/pretty-json";
import { requestId } from "hono/request-id";
import { db } from "@/drizzle/db";
import { handleError, OpenStatusApiError } from "@/libs/errors/main-util";
import { getAllowedOrigins } from "@/libs/utils/cors-origins";
import { api } from "@/routes/v1";

const allowedOrigins = new Set(getAllowedOrigins());

export const app = new Hono();

app.use(
	cors({
		origin: (origin) => (allowedOrigins.has(origin) ? origin : null),
		credentials: true,
		exposeHeaders: ["X-Cache-Status", "Content-Disposition"],
	}),
);
app.use(requestId());
app.use(logger());
app.use(prettyJSON());
app.use(httpInstrumentationMiddleware({ serviceName: "certora-backend" }));

app.onError(handleError);
// unknown routes get the standard error JSON, not Hono's plain-text "404 Not Found"
app.notFound((c) =>
	handleError(
		new OpenStatusApiError({
			code: "NOT_FOUND",
			message: `No route for ${c.req.method} ${c.req.path}`,
		}),
		c,
	),
);

app.route("/v1", api);

app.get("/health", async (c) => {
	const started = Date.now();
	let database: { status: "up" | "down"; error?: string };
	try {
		await db.execute(sql`SELECT 1`);
		database = { status: "up" };
	} catch (err) {
		database = { status: "down", error: err instanceof Error ? err.message : "unknown" };
	}
	const healthy = database.status === "up";
	return c.json(
		{
			status: healthy ? "healthy" : "unhealthy",
			timestamp: new Date().toISOString(),
			uptime: process.uptime(),
			services: { database },
			responseTime: Date.now() - started,
		},
		healthy ? 200 : 503,
	);
});
