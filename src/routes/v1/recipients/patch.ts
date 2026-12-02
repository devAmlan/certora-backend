import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { updateIfExists } from "@/repositories/recipient";
import { invalidateRecipientCache } from "@/services/recipient-service";
import type { recipientsApi } from "./index";
import { PatchRecipientSchema, RecipientIdParamSchema, RecipientResponseSchema } from "./schema";
import { toRecipientResponse } from "./serialize";

const route = createRoute({
	method: "patch",
	tags: ["recipient"],
	summary: "Rename a recipient",
	description:
		"Email can't change (it identifies the recipient). Names already printed on issued certificates stay as they are.",
	path: "/{id}",
	middleware: [requirePermission("recipient", "edit")] as const,
	request: {
		params: RecipientIdParamSchema,
		body: {
			description: "New name",
			required: true,
			content: { "application/json": { schema: PatchRecipientSchema } },
		},
	},
	responses: {
		200: {
			description: "The renamed recipient",
			content: { "application/json": { schema: RecipientResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPatchRecipient = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const row = await updateIfExists(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.req.valid("json"),
		);
		if (!row) throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Recipient not found" });
		await invalidateRecipientCache();
		return c.json(toRecipientResponse(row), 200);
	});
