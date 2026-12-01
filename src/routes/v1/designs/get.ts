import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/design";
import type { designsApi } from "./index";
import { DesignIdParamSchema, DesignResponseSchema } from "./schema";
import { toDesignResponse } from "./serialize";
import { designViewer } from "./viewer";

const getRoute = createRoute({
	method: "get",
	tags: ["design"],
	summary: "Get a design",
	description: "One design with its document.",
	path: "/{id}",
	middleware: [requirePermission("design", "view")] as const,
	request: { params: DesignIdParamSchema },
	responses: {
		200: {
			description: "The design",
			content: { "application/json": { schema: DesignResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetDesign = (api: typeof designsApi) => {
	return api.openapi(getRoute, async (c) => {
		const { id } = c.req.valid("param");
		const row = await findById(id, designViewer(c));
		if (!row) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}
		return c.json(toDesignResponse(row, row.usedInTemplateCount), 200);
	});
};
