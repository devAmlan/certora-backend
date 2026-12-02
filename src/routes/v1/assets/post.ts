import { createRoute } from "@hono/zod-openapi";
import { bodyLimit } from "hono/body-limit";
import { MAX_IMAGE_BYTES } from "@/libs/assets";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { uploadAsset } from "@/services/asset-service";
import type { assetsApi } from "./index";
import { AssetResponseSchema, UploadAssetSchema } from "./schema";
import { toAssetResponse } from "./serialize";

/** the file plus multipart overhead */
const MAX_BODY_BYTES = MAX_IMAGE_BYTES + 64 * 1024;

const route = createRoute({
	method: "post",
	tags: ["asset"],
	summary: "Upload an image",
	description:
		"Uploads an image for designs (logo, signature, background) as `multipart/form-data` with a `file` field. The type and size are read from the bytes: PNG, JPG or SVG (no scripts, event handlers or external references), 2 MB at most. Reference it in a design's image element as `assetId`.",
	path: "/",
	middleware: [
		requirePermission("design", "edit"),
		bodyLimit({
			maxSize: MAX_BODY_BYTES,
			onError: () => {
				throw new OpenStatusApiError({
					code: "BAD_REQUEST",
					message: "Files must be 2 MB or smaller.",
				});
			},
		}),
	] as const,
	request: {
		body: { required: true, content: { "multipart/form-data": { schema: UploadAssetSchema } } },
	},
	responses: {
		201: {
			description: "The stored image",
			content: { "application/json": { schema: AssetResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostAsset = (api: typeof assetsApi) =>
	api.openapi(route, async (c) => {
		const { file } = c.req.valid("form");
		const result = await uploadAsset({
			workspaceId: c.get("workspace").id,
			userId: c.get("user").id,
			fileName: file.name,
			bytes: new Uint8Array(await file.arrayBuffer()),
		});
		if (!result.ok) {
			throw new OpenStatusApiError({ code: "UNPROCESSABLE_ENTITY", message: result.error });
		}
		return c.json(toAssetResponse(result.asset), 201);
	});
