import type { z } from "@hono/zod-openapi";
import type { GalleryTemplate } from "@/repositories/gallery";
import type { DesignDocumentSchema } from "@/routes/v1/designs/schema";
import type { GalleryTemplateSchema } from "./schema";

/** `document` was validated against `DesignDocumentSchema` by the seed script before it was stored. */
export function toGalleryTemplateResponse(
	row: GalleryTemplate,
): z.output<typeof GalleryTemplateSchema> {
	return {
		id: row.id,
		name: row.name,
		category: row.category,
		orientation: row.orientation,
		document: row.document as z.output<typeof DesignDocumentSchema>,
	};
}
