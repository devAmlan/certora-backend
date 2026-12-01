import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById, findJobByIssuance } from "@/repositories/issuance";
import type { issuancesApi } from "./index";
import { IssuanceIdParamSchema, JobResponseSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["issuance"],
	summary: "Issuing progress",
	description: "404 until the issuance has been issued.",
	path: "/{id}/job",
	middleware: [requirePermission("issuance", "view")] as const,
	request: { params: IssuanceIdParamSchema },
	responses: {
		200: {
			description: "Job progress",
			content: { "application/json": { schema: JobResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetIssuanceJob = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		if (!(await findById(id, c.get("workspace").id))) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Issuance not found" });
		}
		const job = await findJobByIssuance(id);
		if (!job)
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "This issuance hasn't been issued yet",
			});
		const { status, total, processed, failed, errors } = job;
		return c.json({ status, total, processed, failed, errors }, 200);
	});
