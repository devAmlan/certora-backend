import { z } from "@hono/zod-openapi";

const UUID_EXAMPLE = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

export const UploadAssetSchema = z.object({
	file: z
		.instanceof(File)
		.openapi({ type: "string", format: "binary", description: "SVG, PNG or JPG, 2 MB at most" }),
});

export const AssetResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Upload id", example: UUID_EXAMPLE }),
		assetId: z.string().openapi({
			description: "How a design's image element references it",
			example: `asset:${UUID_EXAMPLE}`,
		}),
		name: z.string().openapi({ description: "File name, for display", example: "logo.png" }),
		contentType: z
			.enum(["image/png", "image/jpeg", "image/svg+xml"])
			.openapi({ example: "image/png" }),
		sizeBytes: z.number().int().openapi({ example: 48213 }),
		width: z.number().int().openapi({ description: "Intrinsic width (px)", example: 600 }),
		height: z.number().int().openapi({ description: "Intrinsic height (px)", example: 200 }),
		createdAt: z.iso.datetime().openapi({ example: "2026-12-02T10:00:00.000Z" }),
	})
	.openapi("Asset");

export const AssetListQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(50)
		.openapi({ description: "How many, newest first (1–100)", example: 50 }),
});

export const AssetListResponseSchema = z
	.object({ data: AssetResponseSchema.array() })
	.openapi("AssetList");

export const AssetIdParamSchema = z.object({
	id: z.uuid().openapi({ param: { name: "id", in: "path" }, example: UUID_EXAMPLE }),
});

export const BinaryResponseSchema = z.string().openapi({ format: "binary" });
