import type { z } from "@hono/zod-openapi";
import { verificationUrl } from "@/libs/issuance/placeholders";
import { todayIso } from "@/libs/issuance/validation";
import { type CertificateWithRelations, effectiveStatus } from "@/repositories/certificate";
import type { CertificateResponseSchema } from "./schema";

export function toCertificateResponse(
	row: CertificateWithRelations,
): z.output<typeof CertificateResponseSchema> {
	return {
		id: row.id,
		code: row.code,
		recipient: row.recipient,
		name: row.name,
		certificateTemplate: row.certificateTemplate,
		designId: row.designId,
		attributes: row.attributes,
		status: effectiveStatus(row, todayIso()),
		// engagement tracking and emails come in a later phase
		engagement: { isEmailed: false, isViewed: false, isShared: false, isAddedToProfile: false },
		email: { status: row.emailStatus, isOpened: false },
		issueDate: row.issueDate,
		expirationDate: row.expirationDate,
		scheduledAt: null,
		review: {
			reviewedAt: row.reviewedAt?.toISOString() ?? null,
			rejectionReason: row.rejectionReason,
		},
		verificationUrl: verificationUrl(row.code),
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}
