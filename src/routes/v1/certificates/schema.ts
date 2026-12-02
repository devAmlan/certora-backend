import { z } from "@hono/zod-openapi";

const UUID_EXAMPLE = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_LIST = new RegExp(`^${UUID}(,${UUID})*$`, "i");
export const CERTIFICATE_STATUSES = [
	"draft",
	"scheduled",
	"pending_approval",
	"rejected",
	"issued",
	"expired",
] as const;
const STATUS_LIST = new RegExp(
	`^(${CERTIFICATE_STATUSES.join("|")})(,(${CERTIFICATE_STATUSES.join("|")}))*$`,
);

const DateSchema = z.iso.date().openapi({ description: "Date (UTC)", example: "2026-12-01" });

export const CertificateResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Certificate id", example: UUID_EXAMPLE }),
		code: z
			.string()
			.openapi({ description: "Public 16-character code", example: "7K2QX9M4A1BZ0P3R" }),
		recipient: z
			.object({
				id: z.uuid().openapi({ description: "Recipient id", example: UUID_EXAMPLE }),
				name: z.string().openapi({ description: "Recipient name", example: "Ishaan Gupta" }),
				email: z
					.string()
					.openapi({ description: "Recipient email", example: "ishaan@example.com" }),
			})
			.openapi({ description: "Who the certificate was issued to" }),
		name: z
			.string()
			.openapi({ description: "Name as printed on the certificate", example: "Ishaan Gupta" }),
		certificateTemplate: z
			.object({
				id: z.uuid().openapi({ description: "Template id", example: UUID_EXAMPLE }),
				name: z.string().openapi({ description: "Template name", example: "The AI Notes" }),
			})
			.openapi({ description: "The template it was issued from" }),
		designId: z.uuid().openapi({ description: "Design id", example: UUID_EXAMPLE }),
		attributes: z.record(z.string(), z.string()).openapi({
			description: "Custom attribute values",
			example: { "[custom.course_level]": "Advanced" },
		}),
		status: z
			.enum(CERTIFICATE_STATUSES)
			.openapi({ description: "Certificate status", example: "issued" }),
		engagement: z
			.object({
				isEmailed: z.boolean().openapi({ description: "Emailed to the recipient", example: false }),
				isViewed: z.boolean().openapi({ description: "Viewed by the recipient", example: false }),
				isShared: z.boolean().openapi({ description: "Shared", example: false }),
				isAddedToProfile: z
					.boolean()
					.openapi({ description: "Added to a profile", example: false }),
			})
			.openapi({ description: "Recipient engagement (tracking comes later)" }),
		email: z
			.object({
				status: z
					.enum(["not_sent", "sent", "bounced"])
					.openapi({ description: "Email status", example: "not_sent" }),
				isOpened: z.boolean().openapi({ description: "Email opened", example: false }),
			})
			.openapi({ description: "Email delivery (sending comes later)" }),
		issueDate: DateSchema,
		expirationDate: DateSchema.nullable().openapi({ description: "Expiry date, or null" }),
		scheduledAt: z.iso
			.datetime()
			.nullable()
			.openapi({ description: "Scheduled issue time", example: null }),
		review: z
			.object({
				reviewedAt: z.iso.datetime().nullable().openapi({
					description: "When an owner last approved or rejected it",
					example: null,
				}),
				rejectionReason: z
					.string()
					.nullable()
					.openapi({ description: "Why it was rejected, if it was", example: null }),
			})
			.openapi({ description: "Approval review (certificates issued by admins and members)" }),
		createdById: z.uuid().nullable().openapi({
			description:
				"Who issued it (null for drafts and deleted users). Anyone but the owner can delete only their own, and only while not issued",
			example: UUID_EXAMPLE,
		}),
		verificationUrl: z.string().openapi({
			description: "Public verification page (only works once issued)",
			example: "https://app.example.com/verify/7K2QX9M4A1BZ0P3R",
		}),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "Creation time (UTC)", example: "2026-12-01T10:00:00.000Z" }),
		updatedAt: z.iso
			.datetime()
			.openapi({ description: "Last update (UTC)", example: "2026-12-01T10:00:00.000Z" }),
	})
	.openapi("Certificate");

/**
 * A row of the certificate list: a certificate, or a recipient of a draft issuance (`status:
 * draft`, with `issuanceId` to continue it; no code, recipient id or issue date yet).
 */
export const CertificateListItemSchema = CertificateResponseSchema.extend({
	recipient: z
		.object({
			id: z
				.uuid()
				.nullable()
				.openapi({ description: "Recipient id; null for drafts", example: UUID_EXAMPLE }),
			name: z.string().openapi({ description: "Recipient name", example: "Ishaan Gupta" }),
			email: z.string().openapi({ description: "Recipient email", example: "ishaan@example.com" }),
		})
		.openapi({ description: "Who the certificate is for" }),
	issueDate: DateSchema.nullable().openapi({ description: "Issue date; null for drafts" }),
	issuanceId: z.uuid().nullable().openapi({
		description: "For drafts: the issuance to continue; null for certificates",
		example: null,
	}),
}).openapi("CertificateListItem");

export const PaginatedCertificateResponseSchema = z
	.object({
		data: CertificateListItemSchema.array().openapi({ description: "Certificates and drafts" }),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 100 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total matching rows", example: 2 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("CertificateList");

export const CertificateIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Certificate id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

/** `[custom.<snake_case_key>]`, as designs name their custom attributes */
const ATTRIBUTE_PLACEHOLDER = /^\[custom\.[a-z0-9]+(?:_[a-z0-9]+)*\]$/;

/** A JSON object in a query param: attribute placeholder → the values to match (1–50 each, up to 10 attributes). */
const AttributeFilterSchema = z
	.string()
	.max(4000)
	.transform((value, ctx) => {
		try {
			return JSON.parse(value) as unknown;
		} catch {
			ctx.addIssue({ code: "custom", message: "Must be a JSON object" });
			return z.NEVER;
		}
	})
	.pipe(
		z
			.record(z.string().regex(ATTRIBUTE_PLACEHOLDER), z.array(z.string().max(200)).min(1).max(50))
			.refine((filters) => Object.keys(filters).length <= 10, "At most 10 attributes"),
	);

export const CertificateQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(100)
		.openapi({ description: "Page size, 1–100", example: 20 }),
	offset: z.coerce
		.number()
		.int()
		.min(0)
		.default(0)
		.openapi({ description: "Rows to skip", example: 0 }),
	sort: z
		.enum(["createdAt", "-createdAt", "issueDate", "-issueDate", "name", "-name"])
		.default("-createdAt")
		.openapi({ description: "Sort field; prefix - for descending", example: "-createdAt" }),
	search: z.string().trim().min(1).max(200).optional().openapi({
		description: "Matches recipient name, email and certificate code",
		example: "ishaan",
	}),
	certificateTemplateId: z.string().regex(UUID_LIST).optional().openapi({
		description: "Only these templates (comma-separated)",
		example: UUID_EXAMPLE,
	}),
	certificateTemplateIdNot: z.string().regex(UUID_LIST).optional().openapi({
		description: "Exclude these templates (comma-separated)",
		example: UUID_EXAMPLE,
	}),
	status: z
		.string()
		.regex(STATUS_LIST)
		.optional()
		.openapi({ description: "Only these statuses (comma-separated)", example: "issued" }),
	statusNot: z
		.string()
		.regex(STATUS_LIST)
		.optional()
		.openapi({ description: "Exclude these statuses", example: "draft" }),
	issueDateFrom: DateSchema.optional().openapi({ description: "Issued on or after" }),
	issueDateTo: DateSchema.optional().openapi({ description: "Issued on or before" }),
	recipientId: z
		.uuid()
		.optional()
		.openapi({ description: "Only this recipient", example: UUID_EXAMPLE }),
	attribute: AttributeFilterSchema.optional().openapi({
		type: "string",
		description:
			"Custom attribute values to match, as a JSON object of placeholder → values; a certificate matches when its value is one of them. Drafts are left out.",
		example: '{"[custom.college]":["SRM University"]}',
	}),
	attributeNot: AttributeFilterSchema.optional().openapi({
		type: "string",
		description:
			"Custom attribute values to exclude, as a JSON object of placeholder → values; certificates without a value are kept",
		example: '{"[custom.college]":["SRM University"]}',
	}),
});

export const CertificateAttributesResponseSchema = z
	.object({
		data: z
			.object({
				placeholder: z.string().openapi({ example: "[custom.college]" }),
				label: z.string().openapi({ description: "Label from the designs", example: "College" }),
				type: z.enum(["text", "date", "email"]).openapi({ example: "text" }),
				values: z.array(z.string()).openapi({
					description: "Distinct values, most used first (up to 100)",
					example: ["SRM University", "Northfield College"],
				}),
			})
			.array(),
	})
	.openapi("CertificateAttributes");

export const BulkDeleteCertificatesSchema = z
	.object({
		ids: z
			.array(z.uuid())
			.min(1)
			.max(1000)
			.openapi({ description: "Certificate ids, 1–1000", example: [UUID_EXAMPLE] }),
	})
	.openapi("BulkDeleteCertificates");

export const BulkDeleteResponseSchema = z
	.object({
		deleted: z.number().int().openapi({
			description:
				"Certificates archived. Missing or already deleted ids are skipped, and so are ones the caller may not delete (anyone but the owner: only certificates they created that aren't issued)",
			example: 10,
		}),
	})
	.openapi("BulkDeleteCertificatesResult");

export const DownloadQuerySchema = z.object({
	format: z
		.enum(["pdf", "png"])
		.default("pdf")
		.openapi({ description: "PDF (vector text) or PNG image", example: "pdf" }),
	dpi: z
		.enum(["150", "300"])
		.default("300")
		.openapi({ description: "PNG resolution; ignored for PDF", example: "300" }),
});

export const BinaryResponseSchema = z
	.string()
	.openapi({ description: "Binary file", format: "binary" });

export const BulkExportCertificatesSchema = z
	.object({
		ids: z
			.array(z.uuid())
			.min(1)
			.max(1000)
			.openapi({
				description: "Certificate ids, 1–1000 (1–100 for pdf / png)",
				example: [UUID_EXAMPLE],
			}),
		format: z.enum(["csv", "json", "pdf", "png"]).openapi({
			description: "csv / json: one data file; pdf / png: a ZIP with one file per certificate",
			example: "pdf",
		}),
	})
	.openapi("BulkExportCertificates");

export const ReviewCertificatesSchema = z
	.object({
		ids: z
			.array(z.uuid())
			.min(1)
			.max(1000)
			.openapi({ description: "Certificate ids, 1–1000", example: [UUID_EXAMPLE] }),
	})
	.openapi("ReviewCertificates");

export const RejectCertificatesSchema = ReviewCertificatesSchema.extend({
	reason: z
		.string()
		.trim()
		.max(500)
		.optional()
		.openapi({ description: "Shown to the team", example: "Wrong course name" }),
}).openapi("RejectCertificates");

export const ReviewResponseSchema = z
	.object({
		updated: z.number().int().openapi({ description: "Certificates that changed", example: 8 }),
		skipped: z.number().int().openapi({
			description: "Ids not in the right status, deleted or not in this workspace",
			example: 0,
		}),
	})
	.openapi("ReviewCertificatesResult");
