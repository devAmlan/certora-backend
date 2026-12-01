import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { findTemplateById } from "@/repositories/gallery";
import type { galleryApi } from "./index";
import { GalleryTemplateIdParamSchema, GalleryTemplateSchema } from "./schema";
import { toGalleryTemplateResponse } from "./serialize";

const getTemplateRoute = createRoute({
	method: "get",
	tags: ["gallery"],
	summary: "Get a gallery template",
	path: "/templates/{id}",
	request: { params: GalleryTemplateIdParamSchema },
	responses: {
		200: {
			description: "The gallery template",
			content: { "application/json": { schema: GalleryTemplateSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetGalleryTemplate = (api: typeof galleryApi) => {
	return api.openapi(getTemplateRoute, async (c) => {
		const { id } = c.req.valid("param");
		const row = await findTemplateById(id);
		if (!row) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Gallery template not found" });
		}
		return c.json(toGalleryTemplateResponse(row), 200);
	});
};
