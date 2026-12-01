import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { deleteRow } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { RowParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["issuance"],
	summary: "Delete a row",
	path: "/{id}/rows/{rowId}",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: { params: RowParamSchema },
	responses: { 204: { description: "The row was deleted" }, ...openApiErrorResponses },
});

export const registerDeleteIssuanceRow = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id, rowId } = c.req.valid("param");
		await deleteRow(id, c.get("workspace").id, rowId);
		return c.body(null, 204);
	});
