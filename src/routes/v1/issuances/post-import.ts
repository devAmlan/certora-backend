import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { importSpreadsheet } from "@/services/issuance-service";
import type { issuancesApi } from "./index";
import { ImportSpreadsheetSchema, IssuanceIdParamSchema, IssuanceResponseSchema } from "./schema";
import { toIssuanceResponse } from "./serialize";

const route = createRoute({
	method: "post",
	tags: ["issuance"],
	summary: "Import a spreadsheet",
	description:
		'Replaces the draft\'s columns and rows with a parsed spreadsheet. Each header becomes a column, mapped to the attribute it names (e.g. "Email" → [recipient.email]) or skipped; rows are validated.',
	path: "/{id}/import",
	middleware: [requirePermission("issuance", "edit")] as const,
	request: {
		params: IssuanceIdParamSchema,
		body: {
			description: "Header row and data rows",
			required: true,
			content: { "application/json": { schema: ImportSpreadsheetSchema } },
		},
	},
	responses: {
		200: {
			description: "The issuance with its new columns and counts",
			content: { "application/json": { schema: IssuanceResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostIssuanceImport = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const issuance = await importSpreadsheet(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.req.valid("json"),
		);
		return c.json(await toIssuanceResponse(issuance), 200);
	});
