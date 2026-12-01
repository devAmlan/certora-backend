import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { issue } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import {
	IdempotencyHeaderSchema,
	IssuanceIdParamSchema,
	IssueResponseSchema,
	IssueSchema,
} from "./schema";

const route = createRoute({
	method: "post",
	tags: ["issuance"],
	summary: "Issue certificates",
	description:
		"Issues the valid rows in the background (invalid rows are skipped). Repeating the Idempotency-Key returns the original result. 409: already issued or no valid rows. 422: would exceed the plan's yearly certificate limit.",
	path: "/{id}/issue",
	middleware: [requirePermission("issuance", "issue")] as const,
	request: {
		params: IssuanceIdParamSchema,
		headers: IdempotencyHeaderSchema,
		body: {
			description: "Issue options",
			content: { "application/json": { schema: IssueSchema } },
		},
	},
	responses: {
		202: {
			description: "Issuing has started",
			content: { "application/json": { schema: IssueResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostIssuanceIssue = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const result = await issue(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.req.valid("header")["idempotency-key"],
			c.req.valid("json"),
			c.get("workspace").role,
		);
		return c.json(result, 202);
	});
