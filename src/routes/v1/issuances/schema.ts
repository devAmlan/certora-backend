import { z } from "@hono/zod-openapi";

const UUID_EXAMPLE = "3f2a1b0c-9d8e-4f7a-b6c5-d4e3f2a1b0c9";
const MAX_CELL_LENGTH = 1000;

const IdSchema = z.uuid().openapi({ description: "Id", example: UUID_EXAMPLE });
const AttributeSchema = z
	.string()
	.regex(/^\[[a-z_]+\.[a-z0-9_]+\]$/)
	.openapi({ description: "Attribute placeholder", example: "[recipient.name]" });

export const IssuanceColumnSchema = z
	.object({
		id: IdSchema,
		title: z.string().openapi({ description: "Column title", example: "Recipient Name" }),
		attribute: AttributeSchema.nullable().openapi({
			description: "Mapped attribute; null = skipped",
		}),
		isRequired: z
			.boolean()
			.openapi({ description: "Required columns can't be removed or remapped", example: true }),
	})
	.openapi("IssuanceColumn");

export const IssuanceAttributeSchema = z
	.object({
		placeholder: AttributeSchema,
		label: z.string().openapi({ description: "Display label", example: "Recipient Name" }),
		type: z.enum(["text", "date", "email"]).openapi({ description: "Value type", example: "text" }),
		isRequired: z.boolean().openapi({ description: "Must have a value to issue", example: true }),
	})
	.openapi("IssuanceAttribute");

export const IssuanceResponseSchema = z
	.object({
		id: IdSchema,
		certificateTemplateId: IdSchema,
		designId: IdSchema,
		method: z
			.enum(["manual", "spreadsheet"])
			.openapi({ description: "How recipients are added", example: "manual" }),
		status: z
			.enum(["draft", "scheduled", "issuing", "completed", "failed"])
			.openapi({ description: "Issuance status", example: "draft" }),
		columns: IssuanceColumnSchema.array().openapi({
			description: "Recipient table columns, in order",
		}),
		availableAttributes: IssuanceAttributeSchema.array().openapi({
			description: "Attributes a column can be mapped to",
		}),
		requiresApproval: z.boolean().openapi({
			description: "Its certificates wait for an owner's approval (issued by an admin or member)",
			example: false,
		}),
		rowCount: z.number().int().openapi({ description: "Recipients added", example: 3 }),
		validRowCount: z
			.number()
			.int()
			.openapi({ description: "Recipients ready to issue", example: 2 }),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "Creation time (UTC)", example: "2026-12-01T10:00:00.000Z" }),
	})
	.openapi("Issuance");

export const CreateIssuanceSchema = z
	.object({
		certificateTemplateId: IdSchema,
		designId: IdSchema.optional().openapi({
			description: "Defaults to the template's first design",
		}),
		method: z
			.enum(["manual", "spreadsheet"])
			.openapi({ description: "How recipients are added", example: "manual" }),
		hasConsent: z.literal(true).openapi({
			description: "Confirms the right to use the recipients' personal data; must be true",
			example: true,
		}),
	})
	.openapi("CreateIssuance");

export const IssuanceIdParamSchema = z.object({
	id: z.uuid().openapi({
		description: "Issuance id",
		example: UUID_EXAMPLE,
		param: { name: "id", in: "path" },
	}),
});

export const ColumnParamSchema = IssuanceIdParamSchema.extend({
	columnId: z.uuid().openapi({
		description: "Column id",
		example: UUID_EXAMPLE,
		param: { name: "columnId", in: "path" },
	}),
});

export const RowParamSchema = IssuanceIdParamSchema.extend({
	rowId: z.uuid().openapi({
		description: "Row id",
		example: UUID_EXAMPLE,
		param: { name: "rowId", in: "path" },
	}),
});

const TitleSchema = z
	.string()
	.trim()
	.min(1)
	.max(100)
	.openapi({ description: "Column title", example: "Course Level" });

export const CreateColumnSchema = z
	.object({ title: TitleSchema, attribute: AttributeSchema.nullable() })
	.openapi("CreateIssuanceColumn");

export const PatchColumnSchema = z
	.object({ title: TitleSchema, attribute: AttributeSchema.nullable() })
	.partial()
	.refine((body) => Object.keys(body).length > 0, {
		message: "Provide at least one field to update",
	})
	.openapi("PatchIssuanceColumn");

/** Cell values keyed by column id. */
const ValuesSchema = z.record(z.uuid(), z.string().max(MAX_CELL_LENGTH)).openapi({
	description: "Cell values keyed by column id",
	example: { [UUID_EXAMPLE]: "Ishaan Gupta" },
});

export const IssuanceRowSchema = z
	.object({
		id: IdSchema,
		values: ValuesSchema,
		errors: z
			.array(
				z.object({
					attribute: z
						.string()
						.openapi({ description: "Attribute with the problem", example: "[recipient.email]" }),
					message: z
						.string()
						.openapi({ description: "What to fix", example: "Enter a valid email" }),
				}),
			)
			.openapi({ description: "Validation results for this row (row data, not an API error)" }),
		isValid: z.boolean().openapi({ description: "Ready to issue", example: false }),
	})
	.openapi("IssuanceRow");

export const CreateRowsSchema = z
	.object({
		rows: z
			.array(z.object({ values: ValuesSchema }))
			.min(1)
			.max(500),
	})
	.openapi("CreateIssuanceRows");

export const CreatedRowsResponseSchema = z
	.object({ data: IssuanceRowSchema.array().openapi({ description: "The added rows" }) })
	.openapi("CreatedIssuanceRows");

export const PatchRowSchema = z.object({ values: ValuesSchema }).openapi("PatchIssuanceRow");

export const RowsQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(500)
		.default(100)
		.openapi({ description: "Page size, 1–500", example: 100 }),
	offset: z.coerce
		.number()
		.int()
		.min(0)
		.default(0)
		.openapi({ description: "Rows to skip", example: 0 }),
	validity: z
		.enum(["valid", "invalid"])
		.optional()
		.openapi({ description: "Only valid or invalid rows", example: "invalid" }),
});

export const PaginatedRowsResponseSchema = z
	.object({
		data: IssuanceRowSchema.array().openapi({ description: "Rows, in the order added" }),
		pagination: z
			.object({
				limit: z.number().int().openapi({ description: "Page size", example: 100 }),
				offset: z.number().int().openapi({ description: "Rows skipped", example: 0 }),
				total: z.number().int().openapi({ description: "Total matching rows", example: 3 }),
			})
			.openapi({ description: "Pagination info" }),
	})
	.openapi("IssuanceRowList");

export const PreviewQuerySchema = z.object({
	rowId: z.uuid().optional().openapi({
		description: "Row to preview; defaults to the first valid row",
		example: UUID_EXAMPLE,
	}),
	format: z
		.enum(["png", "pdf"])
		.default("png")
		.openapi({ description: "Image or PDF", example: "png" }),
});

export const IdempotencyHeaderSchema = z.object({
	"idempotency-key": z
		.string()
		.min(8)
		.max(200)
		.openapi({
			description: "Unique per issue attempt; repeating it returns the original result",
			example: "b1d4c2e0-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
			param: { name: "Idempotency-Key", in: "header" },
		}),
});

const DateSchema = z.iso.date().openapi({ description: "Date (UTC)", example: "2026-12-01" });

export const IssueSchema = z
	.object({
		issueDate: DateSchema.optional().openapi({ description: "Defaults to today (UTC)" }),
		expirationDate: DateSchema.nullable()
			.optional()
			.openapi({ description: "For rows without their own expiry" }),
		sendEmail: z
			.boolean()
			.optional()
			.openapi({ description: "Email recipients (not sent yet; stored)", example: false }),
	})
	.openapi("IssueIssuance");

export const IssueResponseSchema = z
	.object({
		jobId: IdSchema,
		status: z.literal("queued").openapi({ description: "Job status", example: "queued" }),
		issuableRowCount: z
			.number()
			.int()
			.openapi({ description: "Certificates being issued", example: 118 }),
		skippedRowCount: z.number().int().openapi({ description: "Invalid rows skipped", example: 2 }),
		requiresApproval: z.boolean().openapi({
			description: "Issued by a non-owner: the certificates wait for an owner's approval",
			example: false,
		}),
	})
	.openapi("IssueResult");

export const JobResponseSchema = z
	.object({
		status: z
			.enum(["queued", "running", "succeeded", "failed"])
			.openapi({ description: "Job status", example: "running" }),
		total: z.number().int().openapi({ description: "Certificates to issue", example: 118 }),
		processed: z.number().int().openapi({ description: "Certificates issued so far", example: 40 }),
		failed: z.number().int().openapi({ description: "Rows that failed", example: 0 }),
		errors: z
			.array(z.string())
			.openapi({ description: "Why the job failed, if it did", example: [] }),
	})
	.openapi("IssuanceJob");

export const BinaryResponseSchema = z
	.string()
	.openapi({ description: "Binary file", format: "binary" });

const MAX_IMPORT_ROWS = 5000;
const MAX_IMPORT_COLUMNS = 50;

export const ImportSpreadsheetSchema = z
	.object({
		headers: z
			.array(z.string().max(200))
			.min(1)
			.max(MAX_IMPORT_COLUMNS)
			.openapi({
				description: "The spreadsheet's header row, one entry per column",
				example: ["Recipient Name", "Recipient Email"],
			}),
		rows: z
			.array(z.array(z.string().max(MAX_CELL_LENGTH)).max(MAX_IMPORT_COLUMNS))
			.max(MAX_IMPORT_ROWS)
			.openapi({
				description: `Data rows (cells in header order), at most ${MAX_IMPORT_ROWS}; blank rows are dropped`,
				example: [["Ada Lovelace", "ada@example.com"]],
			}),
	})
	.openapi("ImportIssuanceSpreadsheet");
