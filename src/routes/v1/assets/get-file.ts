import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { readAsset } from "@/services/asset-service";
import type { assetsApi } from "./index";
import { AssetIdParamSchema, BinaryResponseSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["asset"],
	summary: "An uploaded image's file",
	description:
		"The image itself, for members of its workspace. Uploads never change, so browsers may cache it. Served with a sandboxing CSP so an SVG opened directly can't run anything.",
	path: "/{id}/file",
	middleware: [requirePermission("design", "view")] as const,
	request: { params: AssetIdParamSchema },
	responses: {
		200: {
			description: "The image",
			content: {
				"image/png": { schema: BinaryResponseSchema },
				"image/jpeg": { schema: BinaryResponseSchema },
				"image/svg+xml": { schema: BinaryResponseSchema },
			},
		},
		...openApiErrorResponses,
	},
});

export const registerGetAssetFile = (api: typeof assetsApi) =>
	api.openapi(route, async (c) => {
		const file = await readAsset(c.req.valid("param").id, c.get("workspace").id);
		if (!file) throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Image not found" });
		return c.body(new Uint8Array(file.bytes), 200, {
			"Content-Type": file.asset.contentType,
			"Content-Disposition": "inline",
			"Cache-Control": "private, max-age=31536000, immutable",
			"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
			"X-Content-Type-Options": "nosniff",
		});
	});
