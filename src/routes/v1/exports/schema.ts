import { z } from "@hono/zod-openapi";

const UUID_EXAMPLE = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

export const ExportResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Export id", example: UUID_EXAMPLE }),
		resource: z
			.enum(["certificates"])
			.openapi({ description: "What was exported", example: "certificates" }),
		format: z.enum(["csv", "json", "pdf", "png"]).openapi({
			description: "csv / json are data files; pdf / png are a ZIP of rendered certificates",
			example: "pdf",
		}),
		fileName: z
			.string()
			.openapi({ description: "Download file name", example: "certificates-pdf-2026-12-01.zip" }),
		contentType: z
			.string()
			.openapi({ description: "MIME type of the file", example: "application/zip" }),
		sizeBytes: z.number().int().openapi({ description: "File size in bytes", example: 107_000 }),
		itemCount: z.number().int().openapi({ description: "Certificates in the export", example: 12 }),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "When it was exported", example: "2026-12-01T16:51:00.000Z" }),
		expiresAt: z.iso.datetime().openapi({
			description: "After this it is no longer listed or downloadable",
			example: "2026-12-15T16:51:00.000Z",
		}),
	})
	.openapi("Export");

export const PaginatedExportResponseSchema = z
	.object({
		data: ExportResponseSchema.array().openapi({ description: "Exports, newest first by default" }),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 20 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total exports", example: 2 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("ExportList");

export const ExportQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(20)
		.openapi({ description: "Page size, 1–100", example: 20 }),
	offset: z.coerce
		.number()
		.int()
		.min(0)
		.default(0)
		.openapi({ description: "Rows to skip", example: 0 }),
	sort: z.enum(["createdAt", "-createdAt"]).default("-createdAt").openapi({
		description: "Sort by creation time; prefix - for newest first",
		example: "-createdAt",
	}),
});

export const ExportIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Export id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

export const ExportFileResponseSchema = z
	.string()
	.openapi({ type: "string", format: "binary", description: "The exported file" });
