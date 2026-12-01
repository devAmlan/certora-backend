import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById, listRowsPage } from "@/repositories/issuance";
import type { issuancesApi } from "./index";
import { IssuanceIdParamSchema, PaginatedRowsResponseSchema, RowsQuerySchema } from "./schema";
import { toRowResponse } from "./serialize";

const route = createRoute({
	method: "get",
	tags: ["issuance"],
	summary: "List an issuance's rows",
	path: "/{id}/rows",
	middleware: [requirePermission("issuance", "view")] as const,
	request: { params: IssuanceIdParamSchema, query: RowsQuerySchema },
	responses: {
		200: {
			description: "A page of rows",
			content: { "application/json": { schema: PaginatedRowsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetIssuanceRows = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		const query = c.req.valid("query");
		if (!(await findById(id, c.get("workspace").id))) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Issuance not found" });
		}
		const { data, total } = await listRowsPage(id, query);
		return c.json(
			{
				data: data.map(toRowResponse),
				pagination: { limit: query.limit, offset: query.offset, total },
			},
			200,
		);
	});
