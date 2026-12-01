import { verificationUrl } from "@/libs/issuance/placeholders";
import { todayIso } from "@/libs/issuance/validation";
import { createZip } from "@/libs/zip";
import { type CertificateWithRelations, effectiveStatus } from "@/repositories/certificate";
import { renderCertificate } from "@/services/certificate-render-service";

export type ExportFormat = "csv" | "json" | "pdf" | "png";

/** Rendering is slow (a headless browser per file), so file exports stay small until exports run in a worker. */
export const MAX_RENDERED_EXPORT = 100;

export type ExportFile = { bytes: Uint8Array; contentType: string; fileName: string };

/** One certificate as exported to CSV / JSON: what's printed plus how to verify it. */
function exportRecord(certificate: CertificateWithRelations, today: string) {
	return {
		code: certificate.code,
		name: certificate.name,
		email: certificate.recipient.email,
		certificateTemplate: certificate.certificateTemplate.name,
		status: effectiveStatus(certificate, today),
		issueDate: certificate.issueDate,
		expirationDate: certificate.expirationDate,
		verificationUrl: verificationUrl(certificate.code),
		attributes: certificate.attributes,
	};
}

/** Neutralises spreadsheet formulas (CSV injection) and quotes per RFC 4180. */
function csvCell(value: string): string {
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCsv(certificates: readonly CertificateWithRelations[], today: string): string {
	// one column per custom attribute used by any exported certificate
	const attributeKeys = [...new Set(certificates.flatMap((c) => Object.keys(c.attributes)))].sort();
	const header = [
		"Certificate ID",
		"Name",
		"Email",
		"Certificate Template",
		"Status",
		"Issue Date",
		"Expiration Date",
		"Verification URL",
		...attributeKeys,
	];
	const lines = certificates.map((certificate) => {
		const r = exportRecord(certificate, today);
		return [
			r.code,
			r.name,
			r.email,
			r.certificateTemplate,
			r.status,
			r.issueDate,
			r.expirationDate ?? "",
			r.verificationUrl,
			...attributeKeys.map((key) => r.attributes[key] ?? ""),
		];
	});
	// BOM so Excel opens UTF-8 names correctly
	return `﻿${[header, ...lines].map((cells) => cells.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** Same name twice in a ZIP would overwrite; suffix repeats with -2, -3, … */
function uniqueNames(names: readonly string[]): string[] {
	const seen = new Map<string, number>();
	return names.map((name) => {
		const count = (seen.get(name) ?? 0) + 1;
		seen.set(name, count);
		return count === 1 ? name : name.replace(/(\.[a-z]+)$/, `-${count}$1`);
	});
}

/**
 * Exports certificates as one file: CSV or JSON data, or a ZIP of rendered PDFs / PNGs (300 dpi).
 * The caller enforces {@link MAX_RENDERED_EXPORT} for rendered formats.
 */
export async function exportCertificates(
	certificates: readonly CertificateWithRelations[],
	format: ExportFormat,
): Promise<ExportFile> {
	const today = todayIso();
	const stamp = today;
	if (format === "csv") {
		return {
			bytes: new TextEncoder().encode(toCsv(certificates, today)),
			contentType: "text/csv; charset=utf-8",
			fileName: `certificates-${stamp}.csv`,
		};
	}
	if (format === "json") {
		const json = JSON.stringify(
			certificates.map((c) => exportRecord(c, today)),
			null,
			2,
		);
		return {
			bytes: new TextEncoder().encode(json),
			contentType: "application/json; charset=utf-8",
			fileName: `certificates-${stamp}.json`,
		};
	}
	// the renderer allows 4 pages at a time; the rest wait their turn
	const files = await Promise.all(certificates.map((c) => renderCertificate(c, format, 300)));
	const names = uniqueNames(files.map((f) => f.fileName));
	return {
		bytes: createZip(
			files.map((file, i) => ({ name: names[i] ?? file.fileName, data: file.bytes })),
		),
		contentType: "application/zip",
		fileName: `certificates-${format}-${stamp}.zip`,
	};
}
