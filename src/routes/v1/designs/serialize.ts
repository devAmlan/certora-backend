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
		// Certificate templates (§7) do not exist yet.
		usedInTemplateCount: 0,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/** Full design; `document` was validated against `DesignDocumentSchema` before it was stored. */
export function toDesignResponse(row: Design): DesignResponse {
	const document = row.document as z.output<typeof DesignDocumentSchema>;
	return { ...toDesignSummary({ ...row, page: document.page }), document };
}
