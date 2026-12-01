import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById, updateIfExists } from "@/repositories/design";
import { invalidateDesignCache } from "./cache";
import type { designsApi } from "./index";
import { DesignIdParamSchema, DesignResponseSchema, PatchDesignSchema } from "./schema";
import { toDesignResponse } from "./serialize";
import { assertNotUsedByTemplates } from "./template-usage";
import { designViewer } from "./viewer";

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

		const viewer = designViewer(c);
		const current = await findById(id, viewer);
		if (!current) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}
		// templates only use public designs: everyone issuing from them must be able to open them
		if (body.isPrivate === true && !current.isPrivate) {
			await assertNotUsedByTemplates(id, "make this design private");
		}

		const updated = await updateIfExists(id, viewer, body);
		if (!updated) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}

		await invalidateDesignCache();
		return c.json(toDesignResponse(updated, current.usedInTemplateCount), 200);
	});
};
