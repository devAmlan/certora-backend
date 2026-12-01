import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { updateColumn } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { ColumnParamSchema, IssuanceColumnSchema, PatchColumnSchema } from "./schema";

const route = createRoute({
	method: "patch",
	tags: ["issuance"],
	summary: "Rename or remap a column",
	description: "`attribute: null` skips the column. Required columns can't be remapped (409).",
	path: "/{id}/columns/{columnId}",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: {
		params: ColumnParamSchema,
		body: {
			description: "Fields to change",
			required: true,
			content: { "application/json": { schema: PatchColumnSchema } },
		},
	},
	responses: {
		200: {
			description: "The column",
			content: { "application/json": { schema: IssuanceColumnSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPatchIssuanceColumn = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id, columnId } = c.req.valid("param");
		const column = await updateColumn(id, c.get("workspace").id, columnId, c.req.valid("json"));
		return c.json(
			{
				id: column.id,
				title: column.title,
				attribute: column.attribute,
				isRequired: column.isRequired,
			},
			200,
		);
	});
