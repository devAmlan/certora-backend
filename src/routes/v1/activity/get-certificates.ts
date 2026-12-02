import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById, findCoveredIds, openStatus } from "@/repositories/activity";
import { findByIds } from "@/repositories/certificate";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { toCertificateListItem } from "@/routes/v1/certificates/serialize";
import type { activityApi } from "./index";
import { ActivityCertificatesQuerySchema, ActivityIdParamSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["activity"],
	summary: "An activity's open certificates",
	description:
		"The certificates of this activity that still wait for someone (for approval, or rejected and not yet sent back), by name, so they can be reviewed before acting. Empty for activities with nothing to do.",
	path: "/{id}/certificates",
	middleware: [
		requirePermission("activity", "view"),
		requirePermission("certificate", "view"),
	] as const,
	request: { params: ActivityIdParamSchema, query: ActivityCertificatesQuerySchema },
	responses: {
		200: {
			description: "A page of certificates",
			content: { "application/json": { schema: PaginatedCertificateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetActivityCertificates = (api: typeof activityApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		const { limit, offset } = c.req.valid("query");
		const workspaceId = c.get("workspace").id;
		const activity = await findById(id, workspaceId);
		if (!activity) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Activity not found" });
		}
		const status = openStatus(activity.type);
		const ids = status ? await findCoveredIds(activity, status) : [];
		const page = ids.slice(offset, offset + limit);
		const byId = new Map((await findByIds(page, workspaceId)).map((row) => [row.id, row]));
		const data = page.flatMap((certificateId) => {
			const row = byId.get(certificateId);
			return row ? [toCertificateListItem(row)] : [];
		});
		return c.json({ data, pagination: { limit, offset, total: ids.length } }, 200);
	});
