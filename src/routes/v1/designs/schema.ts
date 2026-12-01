import { z } from "@hono/zod-openapi";

export const DESIGN_KINDS = [
	"badge",
	"certificate",
	"transcript",
	"training_record",
	"assessment",
	"letter",
] as const;

const MAX_ELEMENTS = 500;
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const KIND_LIST = new RegExp(`^(${DESIGN_KINDS.join("|")})(,(${DESIGN_KINDS.join("|")}))*$`);

const UUID_EXAMPLE = "2b1f6c0e-8a4d-4c55-9f0a-3e7d2a1b9c44";

export const DesignKindSchema = z
	.enum(DESIGN_KINDS)
	.openapi({ description: "Kind of document the design is for", example: "certificate" });

const HexColorSchema = z
	.string()
	.regex(HEX_COLOR)
	.openapi({ description: "Hex color", example: "#1F2937" });

// ---------- Design document ----------

const ElementBaseSchema = z.object({
	id: z
		.string()
		.min(1)
		.max(64)
		.openapi({ description: "Client-generated id, unique within the document", example: "el_1" }),
	x: z.number().openapi({ description: "Left edge in page pixels (96 DPI)", example: 120 }),
	y: z.number().openapi({ description: "Top edge in page pixels (96 DPI)", example: 80 }),
	width: z.number().positive().openapi({ description: "Width in page pixels", example: 300 }),
	rotation: z
		.number()
		.min(-360)
		.max(360)
		.default(0)
		.openapi({ description: "Rotation in degrees", example: 0 }),
	isLocked: z
		.boolean()
		.default(false)
		.openapi({ description: "Locked elements cannot be moved in the editor", example: false }),
});

export const ImageElementSchema = ElementBaseSchema.extend({
	kind: z.literal("image").openapi({ description: "Element kind", example: "image" }),
	assetId: z.string().min(1).max(128).openapi({
		description: "Upload UUID or element-catalog asset id",
		example: "badge-gold-01",
	}),
	name: z.string().max(200).openapi({ description: "Display name", example: "Gold seal" }),
	height: z.number().positive().openapi({ description: "Height in page pixels", example: 120 }),
}).openapi("DesignImageElement");

export const TextElementSchema = ElementBaseSchema.extend({
	kind: z.literal("text").openapi({ description: "Element kind", example: "text" }),
	text: z.string().max(5000).openapi({
		description: "Text; may contain attribute placeholders",
		example: "This certifies that [recipient.name]",
	}),
	fontSize: z
		.number()
		.positive()
		.max(1000)
		.openapi({ description: "Font size in px", example: 32 }),
	fontWeight: z
		.number()
		.int()
		.min(100)
		.max(900)
		.openapi({ description: "CSS font weight (100–900)", example: 700 }),
	fontFamily: z
		.enum(["sans", "serif", "script"])
		.openapi({ description: "Font family", example: "serif" }),
	isUppercase: z.boolean().openapi({ description: "Render in upper case", example: false }),
	isItalic: z.boolean().openapi({ description: "Render in italics", example: false }),
	letterSpacing: z.number().openapi({ description: "Letter spacing in px", example: 0 }),
	color: HexColorSchema,
}).openapi("DesignTextElement");

export const QrElementSchema = ElementBaseSchema.extend({
	kind: z.literal("qr").openapi({ description: "Element kind", example: "qr" }),
	source: z
		.enum(["verification", "custom"])
		.openapi({ description: "Verification URL or a custom value", example: "verification" }),
	value: z.string().min(1).max(2048).openapi({
		description: "URL or [certificate.verification_url]",
		example: "[certificate.verification_url]",
	}),
	color: HexColorSchema,
}).openapi("DesignQrElement");

export const DesignElementSchema = z
	.discriminatedUnion("kind", [ImageElementSchema, TextElementSchema, QrElementSchema])
	.openapi("DesignElement");

export const CustomAttributeSchema = z
	.object({
		placeholder: z
			.string()
			.regex(/^\[custom\.[a-z0-9]+(?:_[a-z0-9]+)*\]$/)
			.openapi({ description: "`[custom.<snake_case_key>]`", example: "[custom.course_name]" }),
		label: z
			.string()
			.trim()
			.min(1)
			.max(80)
			.openapi({ description: "Label shown in the editor", example: "Course Name" }),
		group: z.literal("custom").openapi({ description: "Attribute group", example: "custom" }),
		type: z.enum(["text", "date", "email"]).openapi({ description: "Value type", example: "text" }),
		scope: z.enum(["certificate", "fixed"]).openapi({
			description: "certificate: entered per certificate; fixed: same for every certificate",
			example: "certificate",
		}),
		dateFormat: z
			.string()
			.max(40)
			.nullable()
			.default(null)
			.openapi({ description: "Format for date attributes", example: null }),
		isCustom: z.literal(true).openapi({ description: "Always true here", example: true }),
	})
	.openapi("DesignCustomAttribute");

export const DesignPageSchema = z
	.object({
		size: z
			.enum(["a4", "letter"])
			.default("a4")
			.openapi({ description: "Page size", example: "a4" }),
		orientation: z
			.enum(["landscape", "portrait"])
			.default("landscape")
			.openapi({ description: "Page orientation", example: "landscape" }),
	})
	.openapi("DesignPage", { description: "Page settings" });

export const DesignDocumentSchema = z
	.object({
		schemaVersion: z.literal(1).openapi({ description: "Document schema version", example: 1 }),
		page: DesignPageSchema,
		customAttributes: CustomAttributeSchema.array()
			.max(100)
			.default([])
			.openapi({ description: "Custom attributes defined by this design" }),
		elements: DesignElementSchema.array()
			.max(MAX_ELEMENTS)
			.openapi({ description: "Elements in paint order (last is on top)" }),
	})
	.superRefine((doc, ctx) => {
		const seen = new Set<string>();
		doc.elements.forEach((el, i) => {
			if (seen.has(el.id)) {
				ctx.addIssue({
					code: "custom",
					path: ["elements", i, "id"],
					message: `Duplicate element id "${el.id}"`,
				});
			}
			seen.add(el.id);
		});
		const placeholders = new Set<string>();
		doc.customAttributes.forEach((attr, i) => {
			if (placeholders.has(attr.placeholder)) {
				ctx.addIssue({
					code: "custom",
					path: ["customAttributes", i, "placeholder"],
					message: `Duplicate custom attribute ${attr.placeholder}`,
				});
			}
			placeholders.add(attr.placeholder);
		});
	})
	.openapi("DesignDocument");

// ---------- Design resource ----------

const DesignNameSchema = z
	.string()
	.trim()
	.min(1)
	.max(120)
	.openapi({ description: "Design name, 1–120 characters", example: "My design #1" });

export const DesignSummarySchema = z
	.object({
		id: z.uuid().openapi({ description: "Design id", example: UUID_EXAMPLE }),
		name: z.string().openapi({ description: "Design name", example: "My design #1" }),
		kind: DesignKindSchema,
		isPrivate: z.boolean().openapi({
			description: "Private designs are visible only to their creator",
			example: false,
		}),
		thumbnailUrl: z
			.string()
			.nullable()
			.openapi({ description: "Thumbnail image URL; null until rendered", example: null }),
		page: DesignPageSchema,
		usedInTemplateCount: z
			.number()
			.int()
			.openapi({ description: "Certificate templates using this design", example: 0 }),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "Creation time (UTC)", example: "2026-11-30T14:40:02.000Z" }),
		updatedAt: z.iso
			.datetime()
			.openapi({ description: "Last update time (UTC)", example: "2026-11-30T14:40:02.000Z" }),
	})
	.openapi("DesignSummary");

export const DesignResponseSchema = DesignSummarySchema.extend({
	document: DesignDocumentSchema,
}).openapi("Design");

export const PaginatedDesignResponseSchema = z
	.object({
		data: DesignSummarySchema.array().openapi({ description: "Designs (without document)" }),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 100 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total matching designs", example: 1 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("DesignList");

export const DesignSchema = z
	.object({
		name: DesignNameSchema,
		kind: DesignKindSchema,
		document: DesignDocumentSchema,
	})
	.openapi("CreateDesign");

export const PatchDesignSchema = z
	.object({
		name: DesignNameSchema,
		kind: DesignKindSchema,
		document: DesignDocumentSchema,
		isPrivate: z
			.boolean()
			.openapi({ description: "Make the design visible only to its creator", example: false }),
	})
	.partial()
	.refine((body) => Object.keys(body).length > 0, {
		message: "Provide at least one field to update",
	})
	.openapi("PatchDesign");

export const DuplicateDesignSchema = z
	.object({
		name: DesignNameSchema.optional().openapi({
			description: 'Name of the copy; defaults to "Copy of <name>"',
			example: "Copy of My design #1",
		}),
	})
	.openapi("DuplicateDesign");

export const DesignIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Design id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

export const DesignQuerySchema = z.object({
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
		.openapi({ description: "Case-insensitive search on name", example: "design" }),
	kind: z.string().regex(KIND_LIST).optional().openapi({
		description: "Only these kinds (comma-separated)",
		example: "certificate,badge",
	}),
	kindNot: z
		.string()
		.regex(KIND_LIST)
		.optional()
		.openapi({ description: "Exclude these kinds (comma-separated)", example: "letter" }),
	createdAtFrom: z.iso
		.date()
		.optional()
		.openapi({ description: "Created on or after this date (UTC)", example: "2026-01-01" }),
	createdAtTo: z.iso
		.date()
		.optional()
		.openapi({ description: "Created on or before this date (UTC)", example: "2026-12-31" }),
	usedInTemplate: z
		.union([z.literal("true"), z.literal("false")])
		.optional()
		.openapi({ description: "Whether a certificate template uses the design", example: "false" }),
});
