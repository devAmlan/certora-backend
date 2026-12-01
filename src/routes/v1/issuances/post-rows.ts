import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { addRows } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { CreatedRowsResponseSchema, CreateRowsSchema, IssuanceIdParamSchema } from "./schema";
import { toRowResponse } from "./serialize";

const route = createRoute({
	method: "post",
	tags: ["issuance"],
	summary: "Add rows",
	description: "1–500 rows. Each is validated; invalid rows are stored with their errors.",
	path: "/{id}/rows",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: {
		params: IssuanceIdParamSchema,
		body: {
			description: "Rows to add",
			required: true,
			content: { "application/json": { schema: CreateRowsSchema } },
		},
	},
	responses: {
		201: {
			description: "The added rows",
			content: { "application/json": { schema: CreatedRowsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostIssuanceRows = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const rows = await addRows(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.req.valid("json").rows,
		);
		return c.json({ data: rows.map(toRowResponse) }, 201);
	});
