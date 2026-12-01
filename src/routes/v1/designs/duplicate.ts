import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { create, findById } from "@/repositories/design";
import { invalidateDesignCache } from "./cache";
import type { designsApi } from "./index";
import { DesignIdParamSchema, DesignResponseSchema, DuplicateDesignSchema } from "./schema";
import { toDesignResponse } from "./serialize";

const MAX_NAME_LENGTH = 120;

const duplicateRoute = createRoute({
	method: "post",
	tags: ["design"],
	summary: "Duplicate a design",
	description: "Creates a copy owned by the caller. The body is optional.",
	path: "/{id}/duplicate",
	middleware: [requirePermission("design", "create")] as const,
	request: {
		params: DesignIdParamSchema,
		body: {
			description: "Optional name for the copy",
			content: { "application/json": { schema: DuplicateDesignSchema } },
		},
	},
	responses: {
		201: {
			description: "The copy was created",
			content: { "application/json": { schema: DesignResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerDuplicateDesign = (api: typeof designsApi) => {
	return api.openapi(duplicateRoute, async (c) => {
		const { id } = c.req.valid("param");
		const body = c.req.valid("json");
		const viewer = { workspaceId: c.get("workspace").id, userId: c.get("user").id };

		const source = await findById(id, viewer);
		if (!source) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Design not found" });
		}

		const copy = await create({
			workspaceId: viewer.workspaceId,
			createdById: viewer.userId,
			name: body.name ?? `Copy of ${source.name}`.slice(0, MAX_NAME_LENGTH),
			kind: source.kind,
			document: source.document,
			isPrivate: source.isPrivate,
		});

		await invalidateDesignCache();
		return c.json(toDesignResponse(copy), 201);
	});
};
