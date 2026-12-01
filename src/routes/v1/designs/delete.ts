import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { archive, findById } from "@/repositories/design";
import { invalidateDesignCache } from "./cache";
import type { designsApi } from "./index";
import { DesignIdParamSchema } from "./schema";
import { assertNotUsedByTemplates } from "./template-usage";
import { designViewer } from "./viewer";

const deleteRoute = createRoute({
	method: "delete",
	tags: ["design"],
	summary: "Delete a design",
	description: "Archives the design. Owners and admins only.",
	path: "/{id}",
	middleware: [requirePermission("design", "delete")] as const,
	request: { params: DesignIdParamSchema },
	responses: {
		204: { description: "The design was archived" },
		...openApiErrorResponses,
	},
});

export const registerDeleteDesign = (api: typeof designsApi) => {
	return api.openapi(deleteRoute, async (c) => {
		const { id } = c.req.valid("param");
		const viewer = designViewer(c);
		if (!(await findById(id, viewer))) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}
		await assertNotUsedByTemplates(id, "delete this design");

		const archived = await archive(id, viewer);
		if (!archived) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}

		await invalidateDesignCache();
		return c.body(null, 204);
	});
};
