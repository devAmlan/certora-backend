import type { z } from "@hono/zod-openapi";
import { verificationUrl } from "@/libs/issuance/placeholders";
import { todayIso } from "@/libs/issuance/validation";
import {
	type CertificateWithRelations,
	type DraftRecipient,
	effectiveStatus,
	type ListingItem,
} from "@/repositories/certificate";
import type { CertificateListItemSchema, CertificateResponseSchema } from "./schema";

const NO_ENGAGEMENT = {
	isEmailed: false,
	isViewed: false,
	isShared: false,
	isAddedToProfile: false,
};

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
		engagement: NO_ENGAGEMENT,
		email: { status: row.emailStatus, isOpened: false },
		issueDate: row.issueDate,
		expirationDate: row.expirationDate,
		scheduledAt: null,
		review: {
			reviewedAt: row.reviewedAt?.toISOString() ?? null,
			rejectionReason: row.rejectionReason,
		},
		createdById: row.createdById,
		verificationUrl: verificationUrl(row.code),
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

type ListItem = z.output<typeof CertificateListItemSchema>;

/** A draft issuance's recipient as a list row: a draft with nothing issued yet. */
function toDraftListItem(draft: DraftRecipient): ListItem {
	return {
		id: draft.id,
		code: "",
		recipient: { id: null, name: draft.name, email: draft.email },
		name: draft.name,
		certificateTemplate: draft.certificateTemplate,
		designId: draft.designId,
		attributes: {},
		status: "draft",
		engagement: NO_ENGAGEMENT,
		email: { status: "not_sent", isOpened: false },
		issueDate: null,
		expirationDate: draft.expirationDate,
		scheduledAt: null,
		review: { reviewedAt: null, rejectionReason: null },
		createdById: null,
		verificationUrl: "",
		issuanceId: draft.issuanceId,
		createdAt: draft.createdAt.toISOString(),
		updatedAt: draft.updatedAt.toISOString(),
	};
}

/** A certificate as a list row (not a draft). */
export function toCertificateListItem(row: CertificateWithRelations): ListItem {
	return { ...toCertificateResponse(row), issuanceId: null };
}

export function toListItemResponse(item: ListingItem): ListItem {
	return item.kind === "draft"
		? toDraftListItem(item.draft)
		: toCertificateListItem(item.certificate);
}
