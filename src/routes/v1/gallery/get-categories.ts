import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import type { galleryApi } from "./index";
import { GALLERY_CATEGORIES, GalleryCategoryListResponseSchema } from "./schema";

const getCategoriesRoute = createRoute({
	method: "get",
	tags: ["gallery"],
	summary: "List gallery categories",
	path: "/categories",
	request: {},
	responses: {
		200: {
			description: "Gallery categories in display order",
			content: { "application/json": { schema: GalleryCategoryListResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetGalleryCategories = (api: typeof galleryApi) => {
	return api.openapi(getCategoriesRoute, (c) => c.json({ data: [...GALLERY_CATEGORIES] }, 200));
};
