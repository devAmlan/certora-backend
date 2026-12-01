import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { createDraft } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { CreateIssuanceSchema, IssuanceResponseSchema } from "./schema";
import { toIssuanceResponse } from "./serialize";

const route = createRoute({
	method: "post",
	tags: ["issuance"],
	summary: "Start an issuance",
	description:
		"Starts a draft for a certificate template (and one of its designs), with columns for the attributes the design needs. Spreadsheet issuance is not available yet.",
	path: "/",
	middleware: [requirePermission("issuance", "create")] as const,
	request: {
		body: {
			description: "The draft",
			required: true,
			content: { "application/json": { schema: CreateIssuanceSchema } },
		},
	},
	responses: {
		201: {
			description: "The draft issuance",
			content: { "application/json": { schema: IssuanceResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostIssuance = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const issuance = await createDraft(
			{ workspaceId: c.get("workspace").id, userId: c.get("user").id },
			c.req.valid("json"),
		);
		return c.json(await toIssuanceResponse(issuance), 201);
	});
