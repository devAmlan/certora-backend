import type { z } from "@hono/zod-openapi";
import {
	type AttachedDesign,
	type CertificateTemplate,
	findDesignsForTemplates,
} from "@/repositories/certificate-template";
import type { CertificateTemplateResponseSchema } from "./schema";

type CertificateTemplateResponse = z.output<typeof CertificateTemplateResponseSchema>;

export function toTemplateResponse(
	row: CertificateTemplate,
	designs: AttachedDesign[],
): CertificateTemplateResponse {
	return {
		id: row.id,
		name: row.name,
		description: row.description,
		type: row.type,
		level: row.level,
		format: row.format,
		duration:
			row.durationValue !== null && row.durationUnit !== null
				? { value: row.durationValue, unit: row.durationUnit }
				: null,
		skills: row.skills,
		designIds: designs.map((d) => d.id),
		designs,
		// Certificates (§9) do not exist yet.
		issuedCount: 0,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

/** Responses for several templates, loading their designs in one query. */
export async function toTemplateResponses(
	rows: CertificateTemplate[],
): Promise<CertificateTemplateResponse[]> {
	const designs = await findDesignsForTemplates(rows.map((row) => row.id));
	return rows.map((row) => toTemplateResponse(row, designs.get(row.id) ?? []));
}

export async function toTemplateResponseWithDesigns(
	row: CertificateTemplate,
): Promise<CertificateTemplateResponse> {
	const [response] = await toTemplateResponses([row]);
	if (!response) throw new Error("toTemplateResponses returned nothing");
	return response;
}
