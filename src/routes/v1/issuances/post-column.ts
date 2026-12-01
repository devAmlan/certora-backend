import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { addColumn } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { CreateColumnSchema, IssuanceColumnSchema, IssuanceIdParamSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["issuance"],
	summary: "Add a column",
	description: "Rows are re-validated. 409: the attribute is already mapped.",
	path: "/{id}/columns",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: {
		params: IssuanceIdParamSchema,
		body: {
			description: "The column",
			required: true,
			content: { "application/json": { schema: CreateColumnSchema } },
		},
	},
	responses: {
		201: {
			description: "The column",
			content: { "application/json": { schema: IssuanceColumnSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostIssuanceColumn = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const column = await addColumn(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.req.valid("json"),
		);
		const { id, title, attribute, isRequired } = column;
		return c.json({ id, title, attribute, isRequired }, 201);
	});
