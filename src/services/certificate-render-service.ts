import { RECIPIENT_EMAIL, RECIPIENT_NAME } from "@/libs/issuance/attributes";
import { certificatePlaceholders } from "@/libs/issuance/placeholders";
import { type RenderableDocument, renderDesignHtml, renderPdf, renderPng } from "@/libs/render";
import type { CertificateWithRelations } from "@/repositories/certificate";
import { findById as findTemplate } from "@/repositories/certificate-template";
import { findDocument } from "@/repositories/design";
import { findByIdUnscoped as findIssuance } from "@/repositories/issuance";
import { findById as findWorkspace } from "@/repositories/workspace";
import { workspaceAssetResolver } from "@/services/asset-service";

export type CertificateFormat = "pdf" | "png";

export type RenderedCertificate = { bytes: Uint8Array; contentType: string; fileName: string };

/** recently rendered files, so a page view plus its download don't each launch a render */
const CACHE_MAX_ENTRIES = 50;
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { file: RenderedCertificate; expiresAt: number }>();

function remember(key: string, file: RenderedCertificate): void {
	cache.delete(key);
	cache.set(key, { file, expiresAt: Date.now() + CACHE_TTL_MS });
	// Map keeps insertion order: the first key is the least recently used
	while (cache.size > CACHE_MAX_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest === undefined) break;
		cache.delete(oldest);
	}
}

function recall(key: string): RenderedCertificate | null {
	const hit = cache.get(key);
	if (!hit) return null;
	if (hit.expiresAt < Date.now()) {
		cache.delete(key);
		return null;
	}
	remember(key, hit.file);
	return hit.file;
}

/** ASCII-only, for Content-Disposition */
function fileName(certificate: CertificateWithRelations, format: CertificateFormat): string {
	const slug = `${certificate.name}-${certificate.certificateTemplate.name}`
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80);
	return `${slug || "certificate"}-${certificate.code}.${format}`;
}

/**
 * Renders an issued certificate as PDF or PNG: the design as frozen when it was issued, filled
 * with the certificate's own values, code and dates. Results are cached briefly in memory.
 */
export async function renderCertificate(
	certificate: CertificateWithRelations,
	format: CertificateFormat,
	dpi = 150,
): Promise<RenderedCertificate> {
	const key = `${certificate.id}:${certificate.updatedAt.getTime()}:${format}:${dpi}`;
	const cached = recall(key);
	if (cached) return cached;

	const [issuance, template, workspace] = await Promise.all([
		certificate.issuanceId ? findIssuance(certificate.issuanceId) : null,
		findTemplate(certificate.certificateTemplateId, certificate.workspaceId),
		findWorkspace(certificate.workspaceId),
	]);
	const document =
		issuance?.designSnapshot ?? (await findDocument(certificate.designId, certificate.workspaceId));
	if (!document || !template || !workspace) {
		throw new Error(
			`Can't render certificate ${certificate.id}: design, template or workspace missing`,
		);
	}

	const values = certificatePlaceholders({
		code: certificate.code,
		issueDate: certificate.issueDate,
		expirationDate: certificate.expirationDate,
		issuer: { name: workspace.name, supportEmail: workspace.supportEmail },
		template: { name: template.name, description: template.description },
		values: {
			[RECIPIENT_NAME]: certificate.name,
			[RECIPIENT_EMAIL]: certificate.recipient.email,
			...certificate.attributes,
		},
	});
	// validated against DesignDocumentSchema when the design was saved
	const { html, page } = await renderDesignHtml(document as RenderableDocument, values, {
		resolveAsset: workspaceAssetResolver(certificate.workspaceId),
	});
	const file: RenderedCertificate =
		format === "pdf"
			? {
					bytes: await renderPdf(html, page),
					contentType: "application/pdf",
					fileName: fileName(certificate, "pdf"),
				}
			: {
					bytes: await renderPng(html, page, dpi),
					contentType: "image/png",
					fileName: fileName(certificate, "png"),
				};
	remember(key, file);
	return file;
}
