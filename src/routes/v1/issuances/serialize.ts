import type { z } from "@hono/zod-openapi";
import { countRows, type Issuance, type IssuanceRow, listColumns } from "@/repositories/issuance";
import { availableAttributes } from "@/services/issuance-service";
import type { IssuanceResponseSchema, IssuanceRowSchema } from "./schema";

export async function toIssuanceResponse(
	issuance: Issuance,
): Promise<z.output<typeof IssuanceResponseSchema>> {
	const [columns, counts, attributes] = await Promise.all([
		listColumns(issuance.id),
		countRows(issuance.id),
		availableAttributes(issuance),
	]);
	return {
		id: issuance.id,
		certificateTemplateId: issuance.certificateTemplateId,
		designId: issuance.designId,
		method: issuance.method,
		status: issuance.status,
		requiresApproval: issuance.requiresApproval,
		columns: columns.map(({ id, title, attribute, isRequired }) => ({
			id,
			title,
			attribute,
			isRequired,
		})),
		availableAttributes: attributes,
		rowCount: counts.total,
		validRowCount: counts.valid,
		createdAt: issuance.createdAt.toISOString(),
	};
}

export function toRowResponse(row: IssuanceRow): z.output<typeof IssuanceRowSchema> {
	return { id: row.id, values: row.values, errors: row.errors, isValid: row.isValid };
}
