import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/recipient";
import type { recipientsApi } from "./index";
import { RecipientDetailResponseSchema, RecipientIdParamSchema } from "./schema";
import { toRecipientResponse } from "./serialize";

const route = createRoute({
	method: "get",
	tags: ["recipient"],
	summary: "Get a recipient",
	description: "Profile header and stats.",
	path: "/{id}",
	middleware: [requirePermission("recipient", "view")] as const,
	request: { params: RecipientIdParamSchema },
	responses: {
		200: {
			description: "The recipient",
			content: { "application/json": { schema: RecipientDetailResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetRecipient = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const row = await findById(c.req.valid("param").id, c.get("workspace").id);
		if (!row) throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Recipient not found" });
		return c.json({ ...toRecipientResponse(row), issuerPortalUrl: null }, 200);
	});
