import type { z } from "@hono/zod-openapi";
import type { AssetRow } from "@/repositories/asset";
import { ASSET_ID_PREFIX } from "@/services/asset-service";
import type { AssetResponseSchema } from "./schema";

export function toAssetResponse(row: AssetRow): z.output<typeof AssetResponseSchema> {
	return {
		id: row.id,
		assetId: `${ASSET_ID_PREFIX}${row.id}`,
		name: row.name,
		contentType: row.contentType,
		sizeBytes: row.sizeBytes,
		width: row.width,
		height: row.height,
		createdAt: row.createdAt.toISOString(),
	};
}
