import type { z } from "@hono/zod-openapi";
import { createRoute } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { todayIso } from "@/libs/issuance/validation";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { requirePermission } from "@/middlewares/rbac";
import { countDownloadedSince, monthlyActivity } from "@/repositories/dashboard";
import type { dashboardApi } from "./index";
import { DashboardStatsSchema } from "./schema";

const CACHE_TTL = 60; // 1 minute: recipient downloads don't invalidate it
const MONTHS = 12;

type DashboardStats = z.output<typeof DashboardStatsSchema>;

/** First day of the month `MONTHS - 1` months before this one (UTC), as `YYYY-MM-DD`. */
function windowStart(now = new Date()): string {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1), 1))
		.toISOString()
		.slice(0, 10);
}

const route = createRoute({
	method: "get",
	tags: ["dashboard"],
	summary: "Issuing overview",
	description:
		"Certificates issued and downloaded by recipients over the last 12 months, in total and per month. Cached for a minute.",
	path: "/stats",
	middleware: [requirePermission("certificate", "view")] as const,
	responses: {
		200: {
			description: "The overview",
			content: { "application/json": { schema: DashboardStatsSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetDashboardStats = (api: typeof dashboardApi) =>
	api.openapi(route, async (c) => {
		const workspaceId = c.get("workspace").id;
		const from = windowStart();
		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, { workspaceId, from });
		try {
			const cached = await redisCache.get<DashboardStats>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error("❌ [dashboard] cache read failed:", err instanceof Error ? err.message : err);
		}

		const [months, downloaded] = await Promise.all([
			monthlyActivity(workspaceId, from),
			countDownloadedSince(workspaceId, from),
		]);
		const body: DashboardStats = {
			from,
			to: todayIso(),
			issued: months.reduce((sum, m) => sum + m.issued, 0),
			downloaded,
			months,
		};
		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error("❌ [dashboard] cache write failed:", err instanceof Error ? err.message : err);
		}
		return c.json(body, 200);
	});
