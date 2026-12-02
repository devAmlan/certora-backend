/** Uploaded images: what we accept and what we learn from the bytes (never the client's word). */

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type ImageType = "image/png" | "image/jpeg" | "image/svg+xml";

export const IMAGE_EXTENSIONS: Record<ImageType, string> = {
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/svg+xml": "svg",
};

/** used when an SVG declares no usable size */
const FALLBACK_SIZE = 300;
/** larger than any page; bigger declared sizes are clamped so a placed image stays usable */
const MAX_DIMENSION = 20_000;

export type InspectedImage = { type: ImageType; width: number; height: number };

export type InspectResult = { ok: true; image: InspectedImage } | { ok: false; error: string };

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
	return signature.every((b, i) => bytes[i] === b);
}

function clamp(value: number): number {
	return Math.min(MAX_DIMENSION, Math.max(1, Math.round(value)));
}

function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
	// IHDR follows the 8-byte signature and its 8-byte chunk header
	if (bytes.length < 24) return null;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	return { width: view.getUint32(16), height: view.getUint32(20) };
}

function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let offset = 2;
	while (offset + 9 < bytes.length) {
		if (bytes[offset] !== 0xff) return null;
		const marker = bytes[offset + 1] ?? 0;
		// SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC), carry the frame size
		if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
			return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
		}
		offset += 2 + view.getUint16(offset + 2);
	}
	return null;
}

/** things an SVG must not contain: it's drawn into certificates and served back to browsers */
const UNSAFE_SVG = [
	/<script/i,
	/<foreignObject/i,
	/<!ENTITY/i,
	/<!DOCTYPE/i,
	/\son[a-z]+\s*=/i,
	/javascript:/i,
	/<(?:iframe|embed|object)/i,
	// external references (fonts, images, stylesheets) would load at render time
	/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//i,
	/url\(\s*["']?\s*(?:https?:)?\/\//i,
	/@import/i,
];

/** a length attribute such as `120`, `120px` or `120.5`; other units are ignored */
function svgLength(tag: string, name: string): number | null {
	const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*["']\\s*([0-9.]+)\\s*(px)?\\s*["']`, "i"));
	const value = match?.[1] ? Number(match[1]) : Number.NaN;
	return Number.isFinite(value) && value > 0 ? value : null;
}

function svgSize(text: string): { width: number; height: number } {
	const tag = text.match(/<svg\b[^>]*>/i)?.[0] ?? "";
	const width = svgLength(tag, "width");
	const height = svgLength(tag, "height");
	if (width && height) return { width, height };
	const viewBox = tag.match(/\sviewBox\s*=\s*["']([^"']+)["']/i)?.[1];
	const parts =
		viewBox
			?.trim()
			.split(/[\s,]+/)
			.map(Number) ?? [];
	const [, , vbWidth = 0, vbHeight = 0] = parts;
	if (vbWidth > 0 && vbHeight > 0) {
		if (width) return { width, height: (width * vbHeight) / vbWidth };
		if (height) return { width: (height * vbWidth) / vbHeight, height };
		return { width: vbWidth, height: vbHeight };
	}
	return { width: width ?? FALLBACK_SIZE, height: height ?? FALLBACK_SIZE };
}

/**
 * Works out an upload's real type and size from its bytes: PNG, JPEG or a safe SVG (no scripts,
 * event handlers, entities or external references), 2 MB at most.
 */
export function inspectImage(bytes: Uint8Array): InspectResult {
	if (bytes.length === 0) return { ok: false, error: "The file is empty." };
	if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: "Files must be 2 MB or smaller." };

	if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
		const size = pngSize(bytes);
		if (!size || size.width === 0 || size.height === 0) {
			return { ok: false, error: "This PNG can't be read." };
		}
		return {
			ok: true,
			image: { type: "image/png", width: clamp(size.width), height: clamp(size.height) },
		};
	}
	if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
		const size = jpegSize(bytes);
		if (!size || size.width === 0 || size.height === 0) {
			return { ok: false, error: "This JPG can't be read." };
		}
		return {
			ok: true,
			image: { type: "image/jpeg", width: clamp(size.width), height: clamp(size.height) },
		};
	}

	let text: string;
	try {
		text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return { ok: false, error: "Only SVG, PNG and JPG files are supported." };
	}
	if (!/^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg\b/i.test(text)) {
		return { ok: false, error: "Only SVG, PNG and JPG files are supported." };
	}
	if (UNSAFE_SVG.some((pattern) => pattern.test(text))) {
		return {
			ok: false,
			error:
				"This SVG contains scripts or links to other files. Export it as a plain SVG or a PNG.",
		};
	}
	const size = svgSize(text);
	return {
		ok: true,
		image: { type: "image/svg+xml", width: clamp(size.width), height: clamp(size.height) },
	};
}

/** A display name from the client's file name: no path, no control characters, 120 chars at most. */
export function cleanFileName(name: string): string {
	const base = name.split(/[\\/]/).pop() ?? "";
	const cleaned = [...base]
		.filter((char) => {
			const code = char.charCodeAt(0);
			return code >= 0x20 && code !== 0x7f;
		})
		.join("")
		.trim()
		.slice(0, 120);
	return cleaned || "Image";
}
