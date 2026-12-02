import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { findAttributeValues } from "@/repositories/certificate";
import type { certificatesApi } from "./index";
import { CertificateAttributesResponseSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["certificate"],
	summary: "Attributes to filter certificates by",
	description:
		"The custom attributes (from designs, e.g. College) the workspace's certificates have values for, each with its distinct values, most used first. Feeds the certificate list's filter; pass the picks as `attribute` / `attributeNot` to `GET /certificates`.",
	path: "/attributes",
	middleware: [requirePermission("certificate", "view")] as const,
	responses: {
		200: {
			description: "Attributes and their values",
			content: { "application/json": { schema: CertificateAttributesResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificateAttributes = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const data = await findAttributeValues(c.get("workspace").id);
		return c.json({ data }, 200);
	});
