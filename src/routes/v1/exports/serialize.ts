import type { z } from "@hono/zod-openapi";
import { type DataExport, expiresAt } from "@/repositories/data-export";
import type { ExportResponseSchema } from "./schema";

export function toExportResponse(row: DataExport): z.output<typeof ExportResponseSchema> {
	return {
		id: row.id,
		resource: row.resource,
		format: row.format,
		fileName: row.fileName,
		contentType: row.contentType,
		sizeBytes: row.sizeBytes,
		itemCount: row.itemCount,
		createdAt: row.createdAt.toISOString(),
		expiresAt: expiresAt(row).toISOString(),
	};
}
