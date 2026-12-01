import { z } from "@hono/zod-openapi";
import { DesignDocumentSchema } from "@/routes/v1/designs/schema";

export const GALLERY_CATEGORIES = [
	{ id: "course", label: "Course" },
	{ id: "cpd", label: "CPD" },
	{ id: "completion", label: "Completion" },
	{ id: "participation", label: "Participation" },
	{ id: "webinar", label: "Webinar" },
	{ id: "training", label: "Training" },
	{ id: "recognition", label: "Recognition" },
	{ id: "achievement", label: "Achievement" },
] as const;

const CATEGORY_IDS = [
	"course",
	"cpd",
	"completion",
	"participation",
	"webinar",
	"training",
	"recognition",
	"achievement",
] as const satisfies readonly (typeof GALLERY_CATEGORIES)[number]["id"][];

const UUID_EXAMPLE = "5c0b7e1a-2f4d-4a8b-9c3e-1d2f3a4b5c6d";

export const GalleryCategoryIdSchema = z
	.enum(CATEGORY_IDS)
	.openapi({ description: "Gallery category id", example: "completion" });

export const OrientationSchema = z
	.enum(["landscape", "portrait"])
	.openapi({ description: "Page orientation", example: "landscape" });

export const GalleryCategorySchema = z
	.object({
		id: GalleryCategoryIdSchema,
		label: z.string().openapi({ description: "Display label", example: "Completion" }),
	})
	.openapi("GalleryCategory");

export const GalleryCategoryListResponseSchema = z
	.object({
		data: GalleryCategorySchema.array().openapi({ description: "Categories in display order" }),
	})
	.openapi("GalleryCategoryList");

export const GalleryTemplateSchema = z
	.object({
		id: z.uuid().openapi({ description: "Gallery template id", example: UUID_EXAMPLE }),
		name: z.string().openapi({ description: "Template name", example: "Classic Completion" }),
		category: GalleryCategoryIdSchema,
		orientation: OrientationSchema,
		document: DesignDocumentSchema,
	})
	.openapi("GalleryTemplate");

export const PaginatedGalleryTemplateResponseSchema = z
	.object({
		data: GalleryTemplateSchema.array().openapi({
			description: "Templates with their documents, so clients can render thumbnails",
		}),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 100 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total matching templates", example: 10 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("GalleryTemplateList");

export const GalleryTemplateQuerySchema = z.object({
	category: GalleryCategoryIdSchema.optional(),
	orientation: OrientationSchema.optional(),
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(100)
		.openapi({ description: "Page size, 1–100", example: 100 }),
	offset: z.coerce
		.number()
		.int()
		.min(0)
		.default(0)
		.openapi({ description: "Rows to skip", example: 0 }),
});

export const GalleryTemplateIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Gallery template id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});
