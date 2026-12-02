import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { certificatePlaceholders } from "@/libs/issuance/placeholders";
import { todayIso } from "@/libs/issuance/validation";
import { type RenderableDocument, renderDesignHtml, renderPdf, renderPng } from "@/libs/render";
import { requirePermission } from "@/middlewares/rbac";
import { findById as findTemplate } from "@/repositories/certificate-template";
import { findDocument } from "@/repositories/design";
import { findById, findRow, listColumns, listRowsPage } from "@/repositories/issuance";
import { workspaceAssetResolver } from "@/services/asset-service";
import { attributeValues } from "@/services/issuance-service";
import { hasPermission } from "@/services/permission-service";
import type { issuancesApi } from "./index";
import { BinaryResponseSchema, IssuanceIdParamSchema, PreviewQuerySchema } from "./schema";

/** stands in for the certificate code, which is only generated when issuing */
const PREVIEW_CODE = "PREVIEW000000000";
const PREVIEW_DPI = 150;

const route = createRoute({
	method: "get",
	tags: ["issuance"],
	summary: "Preview a certificate",
	description:
		"Renders the certificate for one row (default: the first valid row) as PNG or PDF, with a sample certificate code. The PDF is a download, so it needs the export permission (403 otherwise); the PNG is the on-screen preview. 409: no valid rows.",
	path: "/{id}/preview",
	middleware: [requirePermission("issuance", "view")] as const,
	request: { params: IssuanceIdParamSchema, query: PreviewQuerySchema },
	responses: {
		200: {
			description: "The rendered certificate",
			content: {
				"image/png": { schema: BinaryResponseSchema },
				"application/pdf": { schema: BinaryResponseSchema },
			},
		},
		...openApiErrorResponses,
	},
});

export const registerGetIssuancePreview = (api: typeof issuancesApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		const { rowId, format } = c.req.valid("query");
		const workspace = c.get("workspace");
		if (
			format === "pdf" &&
			!(await hasPermission(workspace.id, c.get("user").id, workspace.role, "certificate.export"))
		) {
			throw new OpenStatusApiError({
				code: "FORBIDDEN",
				message: "The workspace owner has turned this off for you",
			});
		}
		const issuance = await findById(id, workspace.id);
		if (!issuance)
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Issuance not found" });

		const row = rowId
			? await findRow(rowId, id)
			: (await listRowsPage(id, { limit: 1, offset: 0, validity: "valid" })).data[0];
		if (!row) {
			throw rowId
				? new OpenStatusApiError({ code: "NOT_FOUND", message: "Row not found" })
				: new OpenStatusApiError({
						code: "CONFLICT",
						message: "Add a valid recipient to preview the certificate",
					});
		}

		const [columns, template, document] = await Promise.all([
			listColumns(id),
			findTemplate(issuance.certificateTemplateId, workspace.id),
			issuance.designSnapshot ?? findDocument(issuance.designId, workspace.id),
		]);
		if (!template || !document) {
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "Certificate template or design not found",
			});
		}

		const values = certificatePlaceholders({
			code: PREVIEW_CODE,
			issueDate: issuance.issueDate ?? todayIso(),
			expirationDate: issuance.expirationDate,
			issuer: { name: workspace.name, supportEmail: workspace.supportEmail },
			template: { name: template.name, description: template.description },
			values: attributeValues(row.values, columns),
		});
		// validated against DesignDocumentSchema when the design was saved
		const { html, page } = await renderDesignHtml(document as RenderableDocument, values, {
			resolveAsset: workspaceAssetResolver(c.get("workspace").id),
		});
		const headers = { "Cache-Control": "no-store" };
		if (format === "pdf") {
			const pdf = await renderPdf(html, page);
			return c.body(new Uint8Array(pdf), 200, {
				...headers,
				"Content-Type": "application/pdf",
				"Content-Disposition": 'inline; filename="certificate-preview.pdf"',
			});
		}
		const png = await renderPng(html, page, PREVIEW_DPI);
		return c.body(new Uint8Array(png), 200, { ...headers, "Content-Type": "image/png" });
	});
