import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { updateIfExists } from "@/repositories/design";
import { invalidateDesignCache } from "./cache";
import type { designsApi } from "./index";
import { DesignIdParamSchema, DesignResponseSchema, PatchDesignSchema } from "./schema";
import { toDesignResponse } from "./serialize";

const patchRoute = createRoute({
	method: "patch",
	tags: ["design"],
	summary: "Update a design",
	description:
		"Only the fields provided change. Certificates already issued with the design are not affected.",
	path: "/{id}",
	middleware: [requirePermission("design", "edit")] as const,
	request: {
		params: DesignIdParamSchema,
		body: {
			description: "Fields to update",
			required: true,
			content: { "application/json": { schema: PatchDesignSchema } },
		},
	},
	responses: {
		200: {
			description: "The design was updated",
			content: { "application/json": { schema: DesignResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPatchDesign = (api: typeof designsApi) => {
	return api.openapi(patchRoute, async (c) => {
		const { id } = c.req.valid("param");
		const body = c.req.valid("json");

		const updated = await updateIfExists(
			id,
			{ workspaceId: c.get("workspace").id, userId: c.get("user").id },
			body,
		);
		if (!updated) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}

		await invalidateDesignCache();
		return c.json(toDesignResponse(updated), 200);
	});
};
