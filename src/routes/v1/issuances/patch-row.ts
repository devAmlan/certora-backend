import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { updateRow } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { IssuanceRowSchema, PatchRowSchema, RowParamSchema } from "./schema";
import { toRowResponse } from "./serialize";

const route = createRoute({
	method: "patch",
	tags: ["issuance"],
	summary: "Update a row",
	description: "Only the given cells change; the row is re-validated.",
	path: "/{id}/rows/{rowId}",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: {
		params: RowParamSchema,
		body: {
			description: "Cells to change",
			required: true,
			content: { "application/json": { schema: PatchRowSchema } },
		},
	},
	responses: {
		200: { description: "The row", content: { "application/json": { schema: IssuanceRowSchema } } },
		...openApiErrorResponses,
	},
});

export const registerPatchIssuanceRow = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id, rowId } = c.req.valid("param");
		const row = await updateRow(id, c.get("workspace").id, rowId, c.req.valid("json").values);
		return c.json(toRowResponse(row), 200);
	});
