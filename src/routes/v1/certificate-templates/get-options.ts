import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import type { certificateTemplatesApi } from "./index";
import {
	CertificateTemplateOptionsResponseSchema,
	DURATION_UNITS,
	TEMPLATE_FORMATS,
	TEMPLATE_LEVELS,
	TEMPLATE_TYPES,
} from "./schema";

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const options = (values: readonly string[]) =>
	values.map((value) => ({ value, label: capitalize(value) }));

const OPTIONS = {
	types: options(TEMPLATE_TYPES),
	levels: options(TEMPLATE_LEVELS),
	formats: options(TEMPLATE_FORMATS),
	durationUnits: options(DURATION_UNITS),
};

const getOptionsRoute = createRoute({
	method: "get",
	tags: ["certificate-template"],
	summary: "Certificate template form options",
	description: "Allowed values (and labels) for type, level, format and duration unit.",
	path: "/options",
	middleware: [requirePermission("certificateTemplate", "view")] as const,
	request: {},
	responses: {
		200: {
			description: "Form options",
			content: { "application/json": { schema: CertificateTemplateOptionsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificateTemplateOptions = (api: typeof certificateTemplatesApi) => {
	return api.openapi(getOptionsRoute, (c) => c.json(OPTIONS, 200));
};
