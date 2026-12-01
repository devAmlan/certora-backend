import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { deleteColumn } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { ColumnParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["issuance"],
	summary: "Delete a column",
	description: "Required columns can't be deleted (409).",
	path: "/{id}/columns/{columnId}",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: { params: ColumnParamSchema },
	responses: { 204: { description: "The column was deleted" }, ...openApiErrorResponses },
});

export const registerDeleteIssuanceColumn = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id, columnId } = c.req.valid("param");
		await deleteColumn(id, c.get("workspace").id, columnId);
		return c.body(null, 204);
	});
