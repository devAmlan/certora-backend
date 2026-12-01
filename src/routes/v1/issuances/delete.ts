import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { discardDraft } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { IssuanceIdParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["issuance"],
	summary: "Discard a draft issuance",
	description: "409 once it has been issued.",
	path: "/{id}",
	middleware: [requirePermission("issuance", "delete")] as const,
	request: { params: IssuanceIdParamSchema },
	responses: { 204: { description: "The draft was discarded" }, ...openApiErrorResponses },
});

export const registerDeleteIssuance = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		await discardDraft(c.req.valid("param").id, c.get("workspace").id);
		return c.body(null, 204);
	});
