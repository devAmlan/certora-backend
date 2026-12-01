import type { z } from "@hono/zod-openapi";
import type { Design, DesignSummary } from "@/repositories/design";
import type { DesignDocumentSchema, DesignResponseSchema, DesignSummarySchema } from "./schema";

type DesignSummaryResponse = z.output<typeof DesignSummarySchema>;
type DesignResponse = z.output<typeof DesignResponseSchema>;

export function toDesignSummary(row: DesignSummary): DesignSummaryResponse {
	return {
		id: row.id,
		name: row.name,
		kind: row.kind,
		isPrivate: row.isPrivate,
		thumbnailUrl: row.thumbnailUrl,
		page: row.page,
		usedInTemplateCount: row.usedInTemplateCount,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/**
 * Full design; `document` was validated against `DesignDocumentSchema` before it was stored.
 * `usedInTemplateCount` comes from the row when it was read with usage, else pass it.
 */
export function toDesignResponse(row: Design, usedInTemplateCount: number): DesignResponse {
	const document = row.document as z.output<typeof DesignDocumentSchema>;
	return { ...toDesignSummary({ ...row, page: document.page, usedInTemplateCount }), document };
}
