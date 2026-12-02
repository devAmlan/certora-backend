import { z } from "@hono/zod-openapi";

const UUID_EXAMPLE = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

export const ACTIVITY_TYPES = [
	"issued",
	"submitted_for_approval",
	"approved",
	"rejected",
	"resubmitted",
	"unapproved",
	"deleted",
	"downloaded",
] as const;

export const ActivityQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(10)
		.openapi({ description: "Page size, 1–100", example: 10 }),
	offset: z.coerce.number().int().min(0).max(1000).default(0).openapi({
		description: "Rows to skip, 0–1000 (the newest ~1,100 items can be paged)",
		example: 0,
	}),
});

export const ActivityResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Activity id", example: UUID_EXAMPLE }),
		type: z.enum(ACTIVITY_TYPES).openapi({
			description:
				"What happened: certificates issued, sent for approval, approved, rejected, sent back for approval, moved back to waiting (unapproved) or deleted by the team, or one downloaded by its recipient",
			example: "submitted_for_approval",
		}),
		count: z.number().int().openapi({ description: "Certificates affected", example: 12 }),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "When (UTC)", example: "2026-12-01T10:00:00.000Z" }),
		actor: z
			.object({
				id: z.uuid().openapi({ description: "User id", example: UUID_EXAMPLE }),
				name: z.string().openapi({ description: "User name", example: "Priya Nair" }),
			})
			.nullable()
			.openapi({ description: "Who did it; null for recipients and deleted users" }),
		certificateTemplateName: z
			.string()
			.nullable()
			.openapi({ description: "Template an issuing job used", example: "React Bootcamp" }),
		certificate: z
			.object({
				id: z.uuid().openapi({ description: "Certificate id", example: UUID_EXAMPLE }),
				code: z.string().openapi({ description: "Public code", example: "7K2QX9M4A1BZ0P3R" }),
				name: z.string().openapi({ description: "Recipient name", example: "Ishaan Gupta" }),
			})
			.nullable()
			.openapi({ description: "The certificate a recipient downloaded" }),
		format: z
			.string()
			.nullable()
			.openapi({ description: "Downloaded file format", example: "pdf" }),
		reason: z
			.string()
			.nullable()
			.openapi({ description: "Why they were rejected", example: "Wrong course name" }),
		openCount: z.number().int().openapi({
			description:
				"Certificates still waiting for approval (or, for a rejection, still rejected); 0 when there is nothing to do",
			example: 12,
		}),
	})
	.openapi("Activity");

export const PaginatedActivityResponseSchema = z
	.object({
		data: ActivityResponseSchema.array().openapi({ description: "Activity, newest first" }),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 10 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total activity", example: 42 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("ActivityList");

export const ActivityIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Activity id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

export const RejectActivitySchema = z
	.object({
		reason: z
			.string()
			.trim()
			.max(500)
			.optional()
			.openapi({ description: "Shown to the team", example: "Wrong course name" }),
	})
	.openapi("RejectActivity");

export const ActivityActionResponseSchema = z
	.object({
		updated: z.number().int().openapi({ description: "Certificates that changed", example: 12 }),
		ids: z
			.array(z.uuid())
			.openapi({ description: "The certificates that changed, for undo", example: [UUID_EXAMPLE] }),
	})
	.openapi("ActivityActionResult");

export const ActivityCertificatesQuerySchema = z.object({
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

export const ActivityUnreadResponseSchema = z
	.object({
		count: z
			.number()
			.int()
			.openapi({ description: "Unseen activity by others, capped at 100", example: 3 }),
		seenAt: z.iso.datetime().nullable().openapi({
			description: "When the user last opened the activity (UTC); null if never",
			example: "2026-12-01T10:00:00.000Z",
		}),
	})
	.openapi("ActivityUnread");
