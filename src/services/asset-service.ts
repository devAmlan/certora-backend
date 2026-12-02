import { cleanFileName, IMAGE_EXTENSIONS, inspectImage } from "@/libs/assets";
import { getObjectBytes, putPrivateObject } from "@/libs/s3";
import { type AssetRow, findById, insert } from "@/repositories/asset";

/** How designs reference an uploaded image: `asset:<uuid>`. */
export const ASSET_ID_PREFIX = "asset:";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The upload id in a document's `asset:<uuid>` reference, or `null` for anything else. */
export function uploadedAssetId(assetId: string): string | null {
	if (!assetId.startsWith(ASSET_ID_PREFIX)) return null;
	const id = assetId.slice(ASSET_ID_PREFIX.length);
	return UUID.test(id) ? id : null;
}

export type UploadResult = { ok: true; asset: AssetRow } | { ok: false; error: string };

/**
 * Stores an image someone uploaded: checks its real type and size from the bytes, keeps it in
 * private storage under a server-generated key and records it for the workspace.
 */
export async function uploadAsset(input: {
	workspaceId: string;
	userId: string;
	fileName: string;
	bytes: Uint8Array;
}): Promise<UploadResult> {
	const inspected = inspectImage(input.bytes);
	if (!inspected.ok) return inspected;
	const { type, width, height } = inspected.image;
	const id = crypto.randomUUID();
	const storageKey = `workspaces/${input.workspaceId}/assets/${id}.${IMAGE_EXTENSIONS[type]}`;
	await putPrivateObject({ key: storageKey, body: input.bytes, contentType: type });
	const asset = await insert({
		id,
		workspaceId: input.workspaceId,
		uploadedById: input.userId,
		name: cleanFileName(input.fileName),
		contentType: type,
		sizeBytes: input.bytes.length,
		width,
		height,
		storageKey,
	});
	return { ok: true, asset };
}

/** An uploaded file's bytes and type; `null` if it isn't the workspace's or the file is gone. */
export async function readAsset(
	id: string,
	workspaceId: string,
): Promise<{ asset: AssetRow; bytes: Uint8Array } | null> {
	const asset = await findById(id, workspaceId);
	if (!asset) return null;
	const bytes = await getObjectBytes(asset.storageKey);
	return bytes ? { asset, bytes } : null;
}

/** inlined uploads by `<workspace>:<id>`; uploads never change, so this only bounds memory */
const inlineCache = new Map<string, string>();
const MAX_INLINE_CACHE = 200;

/**
 * Resolves `asset:<uuid>` image references for the renderer as data URLs, only from the given
 * workspace (a design can't draw another workspace's uploads). `null` = draw "Image unavailable".
 */
export function workspaceAssetResolver(workspaceId: string) {
	return async (assetId: string): Promise<string | null> => {
		const id = uploadedAssetId(assetId);
		if (!id) return null;
		const key = `${workspaceId}:${id}`;
		const cached = inlineCache.get(key);
		if (cached) return cached;
		const file = await readAsset(id, workspaceId);
		if (!file) return null;
		const src = `data:${file.asset.contentType};base64,${Buffer.from(file.bytes).toString("base64")}`;
		if (inlineCache.size >= MAX_INLINE_CACHE) {
			const oldest = inlineCache.keys().next().value;
			if (oldest !== undefined) inlineCache.delete(oldest);
		}
		inlineCache.set(key, src);
		return src;
	};
}
