import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/issuance";
import type { issuancesApi } from "./index";
import { IssuanceIdParamSchema, IssuanceResponseSchema } from "./schema";
import { toIssuanceResponse } from "./serialize";

const route = createRoute({
	method: "get",
	tags: ["issuance"],
	summary: "Get an issuance",
	path: "/{id}",
	middleware: [requirePermission("issuance", "view")] as const,
	request: { params: IssuanceIdParamSchema },
	responses: {
		200: {
			description: "The issuance",
			content: { "application/json": { schema: IssuanceResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetIssuance = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const issuance = await findById(c.req.valid("param").id, c.get("workspace").id);
		if (!issuance)
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Issuance not found" });
		return c.json(await toIssuanceResponse(issuance), 200);
	});
