import { z } from "@hono/zod-openapi";
import { CertificateQuerySchema } from "@/routes/v1/certificates/schema";

const UUID_EXAMPLE = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

export const RecipientResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Recipient id", example: UUID_EXAMPLE }),
		name: z.string().openapi({ description: "Name on their profile", example: "Ishaan Gupta" }),
		email: z.string().openapi({
			description: "Email (identifies them; lowercased)",
			example: "ishaan@example.com",
		}),
		certificateCount: z
			.number()
			.int()
			.openapi({ description: "Certificates they have (deleted ones excluded)", example: 2 }),
		lastCertifiedAt: z.iso.datetime().nullable().openapi({
			description: "When their latest certificate was issued; null if none is issued yet",
			example: "2026-11-28T10:00:00.000Z",
		}),
		createdAt: z.iso.datetime().openapi({
			description: "When they were first issued a certificate",
			example: "2026-11-01T09:00:00.000Z",
		}),
	})
	.openapi("Recipient");

export const RecipientDetailResponseSchema = RecipientResponseSchema.extend({
	issuerPortalUrl: z.string().nullable().openapi({
		description: "Their page in the issuer portal (not built yet: always null)",
		example: null,
	}),
}).openapi("RecipientDetail");

const PaginationSchema = z
	.object({
		limit: z.number().int().openapi({ description: "Page size", example: 20 }),
		offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
		total: z.number().int().openapi({ description: "Total matching", example: 2 }),
	})
	.openapi({ description: "Pagination info" });

export const PaginatedRecipientResponseSchema = z
	.object({
		data: RecipientResponseSchema.array().openapi({ description: "Recipients" }),
		pagination: PaginationSchema,
	})
	.openapi("RecipientList");

const PageQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(20)
		.openapi({ description: "Page size, 1–100", example: 20 }),
	offset: z.coerce
		.number()
		.int()
		.min(0)
		.default(0)
		.openapi({ description: "Rows to skip", example: 0 }),
});

export const RecipientQuerySchema = PageQuerySchema.extend({
	sort: z
		.enum(["createdAt", "-createdAt", "name", "-name", "lastCertifiedAt", "-lastCertifiedAt"])
		.default("-createdAt")
		.openapi({ description: "Sort field; prefix - for descending", example: "-createdAt" }),
	search: z
		.string()
		.trim()
		.min(1)
		.max(200)
		.optional()
		.openapi({ description: "Matches name and email", example: "ishaan" }),
	createdAtFrom: z.iso
		.date()
		.optional()
		.openapi({ description: "Added on or after this date (UTC)", example: "2026-01-01" }),
	createdAtTo: z.iso
		.date()
		.optional()
		.openapi({ description: "Added on or before this date (UTC)", example: "2026-12-31" }),
	...CertificateQuerySchema.pick({
		certificateTemplateId: true,
		certificateTemplateIdNot: true,
		status: true,
		statusNot: true,
		issueDateFrom: true,
		issueDateTo: true,
	}).shape,
});

/** The recipient's certificates: the certificate list query, already scoped to the recipient. */
export const RecipientCertificatesQuerySchema = CertificateQuerySchema.omit({ recipientId: true });

export const RecipientIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Recipient id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

export const PatchRecipientSchema = z
	.object({
		name: z.string().trim().min(1).max(200).openapi({
			description: "New name, 1–200 characters. Names already on issued certificates don't change.",
			example: "Ishaan K. Gupta",
		}),
	})
	.openapi("PatchRecipient");

export const BulkDeleteRecipientsSchema = z
	.object({
		ids: z
			.array(z.uuid())
			.min(1)
			.max(1000)
			.openapi({ description: "Recipient ids, 1–1000", example: [UUID_EXAMPLE] }),
	})
	.openapi("BulkDeleteRecipients");

export const BulkDeleteRecipientsResponseSchema = z
	.object({
		deletedRecipients: z
			.number()
			.int()
			.openapi({ description: "Recipients deleted (unknown ids are skipped)", example: 3 }),
		deletedCertificates: z
			.number()
			.int()
			.openapi({ description: "Their certificates deleted with them", example: 7 }),
	})
	.openapi("BulkDeleteRecipientsResult");

export const ActivityQuerySchema = PageQuerySchema.extend({
	type: z.enum(["downloaded"]).optional().openapi({
		description: "Only this kind (only downloads are recorded so far)",
		example: "downloaded",
	}),
	from: z.iso
		.datetime()
		.optional()
		.openapi({ description: "On or after", example: "2026-11-01T00:00:00.000Z" }),
	to: z.iso
		.datetime()
		.optional()
		.openapi({ description: "On or before", example: "2026-12-01T00:00:00.000Z" }),
});

export const ActivityResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Event id", example: UUID_EXAMPLE }),
		type: z.enum(["downloaded"]).openapi({ description: "What they did", example: "downloaded" }),
		format: z
			.string()
			.nullable()
			.openapi({ description: "pdf / png for downloads", example: "pdf" }),
		occurredAt: z.iso
			.datetime()
			.openapi({ description: "When", example: "2026-11-28T10:00:00.000Z" }),
		certificate: z
			.object({
				id: z.uuid().openapi({ description: "Certificate id", example: UUID_EXAMPLE }),
				code: z.string().openapi({ description: "Public code", example: "7K2QX9M4A1BZ0P3R" }),
				name: z
					.string()
					.openapi({ description: "Name on the certificate", example: "Ishaan Gupta" }),
				certificateTemplateName: z
					.string()
					.openapi({ description: "Template it was issued from", example: "The AI Notes" }),
			})
			.openapi({ description: "The certificate it happened on" }),
	})
	.openapi("RecipientActivity");

export const PaginatedActivityResponseSchema = z
	.object({
		data: ActivityResponseSchema.array().openapi({ description: "Activity, newest first" }),
		pagination: PaginationSchema,
	})
	.openapi("RecipientActivityList");
