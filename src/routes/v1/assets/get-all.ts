import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { findRecent } from "@/repositories/asset";
import type { assetsApi } from "./index";
import { AssetListQuerySchema, AssetListResponseSchema } from "./schema";
import { toAssetResponse } from "./serialize";

const route = createRoute({
	method: "get",
	tags: ["asset"],
	summary: "List uploaded images",
	description:
		"The workspace's uploaded images, newest first, for the design editor's Uploads panel.",
	path: "/",
	middleware: [requirePermission("design", "view")] as const,
	request: { query: AssetListQuerySchema },
	responses: {
		200: {
			description: "Uploaded images",
			content: { "application/json": { schema: AssetListResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetAllAssets = (api: typeof assetsApi) =>
	api.openapi(route, async (c) => {
		const rows = await findRecent(c.get("workspace").id, c.req.valid("query").limit);
		return c.json({ data: rows.map(toAssetResponse) }, 200);
	});
