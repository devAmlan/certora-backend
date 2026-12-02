import { z } from "@hono/zod-openapi";

export const TEMPLATE_TYPES = [
	"achievement",
	"event",
	"certification",
	"conference",
	"course",
	"membership",
	"license",
	"program",
] as const;
export const TEMPLATE_LEVELS = [
	"introductory",
	"foundational",
	"intermediate",
	"advanced",
	"professional",
] as const;
export const TEMPLATE_FORMATS = ["online", "offline", "hybrid"] as const;
export const DURATION_UNITS = ["minutes", "hours", "days", "weeks", "months", "years"] as const;

const MAX_DESIGNS = 20;
const UUID_EXAMPLE = "9a1c2b3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d";
const UUID_LIST =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(,[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})*$/i;

const TemplateTypeSchema = z
	.enum(TEMPLATE_TYPES)
	.nullable()
	.openapi({ description: "What the certificate is for", example: "course" });
const TemplateLevelSchema = z
	.enum(TEMPLATE_LEVELS)
	.nullable()
	.openapi({ description: "Difficulty level", example: "intermediate" });
const TemplateFormatSchema = z
	.enum(TEMPLATE_FORMATS)
	.nullable()
	.openapi({ description: "How it is delivered", example: "online" });

export const DurationSchema = z
	.object({
		value: z.number().min(0).max(100_000).openapi({ description: "Amount, ≥ 0", example: 12 }),
		unit: z.enum(DURATION_UNITS).openapi({ description: "Unit", example: "hours" }),
	})
	.openapi("Duration");

const NameSchema = z.string().trim().min(1).max(120).openapi({
	description: "Template name, 1–120 characters, unique in the workspace",
	example: "The AI Notes",
});

const DescriptionSchema = z
	.string()
	.trim()
	.max(2000)
	.transform((value) => value || null)
	.nullable()
	.openapi({
		description: "Plain text, up to 2000 characters; empty clears it",
		example: "A hands-on programme…",
	});

const SkillsSchema = z
	.array(z.string().trim().min(1).max(50))
	.max(30)
	.openapi({
		description: "Up to 30 skills, 1–50 characters each",
		example: ["Note-taking", "Prompting"],
	});

const DesignIdsSchema = z
	.array(z.uuid())
	.min(1)
	.max(MAX_DESIGNS)
	.openapi({
		description: "Designs to attach, in display order (public designs only)",
		example: [UUID_EXAMPLE],
	});

export const AttachedDesignSchema = z
	.object({
		id: z.uuid().openapi({ description: "Design id", example: UUID_EXAMPLE }),
		name: z.string().openapi({ description: "Design name", example: "My design #1" }),
		thumbnailUrl: z
			.string()
			.nullable()
			.openapi({ description: "Thumbnail; null until rendered", example: null }),
	})
	.openapi("AttachedDesign");

export const CertificateTemplateResponseSchema = z
	.object({
		id: z.uuid().openapi({ description: "Certificate template id", example: UUID_EXAMPLE }),
		name: z.string().openapi({ description: "Template name", example: "The AI Notes" }),
		description: z.string().nullable().openapi({ description: "Description", example: null }),
		type: TemplateTypeSchema,
		level: TemplateLevelSchema,
		format: TemplateFormatSchema,
		duration: DurationSchema.nullable().openapi({ description: "Duration, or null" }),
		skills: z.array(z.string()).openapi({ description: "Skills", example: ["Prompting"] }),
		designIds: z
			.array(z.uuid())
			.openapi({ description: "Attached design ids, in order", example: [UUID_EXAMPLE] }),
		designs: AttachedDesignSchema.array().openapi({ description: "Attached designs, in order" }),
		issuedCount: z
			.number()
			.int()
			.openapi({ description: "Certificates issued from this template", example: 0 }),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "Creation time (UTC)", example: "2026-12-01T10:00:00.000Z" }),
		updatedAt: z.iso
			.datetime()
			.openapi({ description: "Last update (UTC)", example: "2026-12-01T10:00:00.000Z" }),
	})
	.openapi("CertificateTemplate");

export const PaginatedCertificateTemplateResponseSchema = z
	.object({
		data: CertificateTemplateResponseSchema.array().openapi({
			description: "Certificate templates",
		}),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 100 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total matching templates", example: 1 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("CertificateTemplateList");

export const CertificateTemplateSchema = z
	.object({
		name: NameSchema,
		designIds: DesignIdsSchema,
		type: TemplateTypeSchema.optional(),
		level: TemplateLevelSchema.optional(),
		format: TemplateFormatSchema.optional(),
		duration: DurationSchema.nullable().optional().openapi({ description: "Duration, or null" }),
		description: DescriptionSchema.optional(),
		skills: SkillsSchema.optional(),
	})
	.openapi("CreateCertificateTemplate");

export const PatchCertificateTemplateSchema = CertificateTemplateSchema.partial()
	.refine((body) => Object.keys(body).length > 0, {
		message: "Provide at least one field to update",
	})
	.openapi("PatchCertificateTemplate");

export const CopyCertificateTemplateSchema = z
	.object({
		name: NameSchema.optional().openapi({
			description: 'Name of the copy; defaults to "Copy of <name>" (numbered if taken)',
			example: "Copy of The AI Notes",
		}),
	})
	.openapi("CopyCertificateTemplate");

export const PutCertificateTemplateDesignsSchema = z
	.object({ designIds: DesignIdsSchema })
	.openapi("PutCertificateTemplateDesigns");

export const CertificateTemplateIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Certificate template id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

export const CertificateTemplateQuerySchema = z.object({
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
		.enum(["createdAt", "-createdAt", "name", "-name"])
		.default("-createdAt")
		.openapi({ description: "Sort field; prefix - for descending", example: "-createdAt" }),
	search: z
		.string()
		.trim()
		.min(1)
		.max(200)
		.optional()
		.openapi({ description: "Case-insensitive search on name", example: "notes" }),
	createdAtFrom: z.iso
		.date()
		.optional()
		.openapi({ description: "Created on or after this date (UTC)", example: "2026-01-01" }),
	createdAtTo: z.iso
		.date()
		.optional()
		.openapi({ description: "Created on or before this date (UTC)", example: "2026-12-31" }),
	designId: z.string().regex(UUID_LIST).optional().openapi({
		description: "Only templates using any of these designs (comma-separated)",
		example: UUID_EXAMPLE,
	}),
	designIdNot: z.string().regex(UUID_LIST).optional().openapi({
		description: "Only templates using none of these designs (comma-separated)",
		example: UUID_EXAMPLE,
	}),
});

const OptionSchema = z.object({
	value: z.string().openapi({ description: "Value to send", example: "course" }),
	label: z.string().openapi({ description: "Display label", example: "Course" }),
});

export const CertificateTemplateOptionsResponseSchema = z
	.object({
		types: OptionSchema.array().openapi({ description: "Template types" }),
		levels: OptionSchema.array().openapi({ description: "Levels" }),
		formats: OptionSchema.array().openapi({ description: "Formats" }),
		durationUnits: OptionSchema.array().openapi({ description: "Duration units" }),
	})
	.openapi("CertificateTemplateOptions");

export const StarterColumnsQuerySchema = z.object({
	designId: z.uuid().optional().openapi({
		description: "Design to issue with; defaults to the first attached design",
		example: UUID_EXAMPLE,
	}),
});

export const StarterColumnsResponseSchema = z
	.object({
		columns: z
			.array(
				z.object({
					title: z.string().openapi({ description: "Column heading", example: "Recipient Name" }),
					attribute: z
						.string()
						.openapi({ description: "Placeholder it fills", example: "[recipient.name]" }),
					isRequired: z
						.boolean()
						.openapi({ description: "Must have a value in every row", example: true }),
				}),
			)
			.openapi({ description: "Columns, in order" }),
	})
	.openapi("CertificateTemplateStarterColumns");
