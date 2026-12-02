import { redisCache } from "@/libs/cache";
import { putPrivateObject } from "@/libs/s3";
import { create, type DataExport } from "@/repositories/data-export";
import type { ExportFile, ExportFormat } from "@/services/certificate-export-service";

const LOG = "[exports]";
const EXPORT_LIST_CACHE = "GET:/v1/exports*";

/** Drops cached Export History lists. Never throws: Redis must not fail the export. */
async function invalidateExportCache(): Promise<void> {
	try {
		const deleted = await redisCache.deletePattern(EXPORT_LIST_CACHE);
		if (deleted > 0) console.log(`🔄 ${LOG} invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(`❌ ${LOG} cache invalidation failed:`, err instanceof Error ? err.message : err);
	}
}

/**
 * Keeps a copy of an export the caller just downloaded so it shows in Export History: uploads the
 * file to a private S3 key, records it, and drops cached history lists. Never throws: the
 * download already succeeded and must not fail because the copy couldn't be saved.
 */
export async function saveExport({
	workspaceId,
	userId,
	format,
	itemCount,
	file,
}: {
	workspaceId: string;
	userId: string;
	format: ExportFormat;
	itemCount: number;
	file: ExportFile;
}): Promise<DataExport | null> {
	const id = crypto.randomUUID();
	const storageKey = `exports/${workspaceId}/${id}/${file.fileName}`;
	try {
		await putPrivateObject({ key: storageKey, body: file.bytes, contentType: file.contentType });
		const row = await create({
			id,
			workspaceId,
			userId,
			resource: "certificates",
			format,
			fileName: file.fileName,
			contentType: file.contentType,
			sizeBytes: file.bytes.byteLength,
			itemCount,
			storageKey,
		});
		console.log(`💾 ${LOG} saved ${file.fileName} (${file.bytes.byteLength} bytes)`);
		await invalidateExportCache();
		return row;
	} catch (err) {
		console.error(
			`❌ ${LOG} couldn't save export to history:`,
			err instanceof Error ? err.message : err,
		);
		return null;
	}
}
