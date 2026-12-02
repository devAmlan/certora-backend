import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { archive } from "@/repositories/asset/asset";
import type { assetsApi } from "./index";
import { AssetIdParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["asset"],
	summary: "Delete an uploaded image",
	description:
		"Removes the image from the workspace's uploads. Designs and certificates that already use it keep showing it.",
	path: "/{id}",
	middleware: [requirePermission("design", "edit")] as const,
	request: { params: AssetIdParamSchema },
	responses: {
		204: { description: "The image was removed from the uploads" },
		...openApiErrorResponses,
	},
});

export const registerDeleteAsset = (api: typeof assetsApi) =>
	api.openapi(route, async (c) => {
		if (!(await archive(c.req.valid("param").id, c.get("workspace").id))) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Image not found" });
		}
		return c.body(null, 204);
	});
