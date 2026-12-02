import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { deleteRecipients } from "@/services/recipient-service";
import type { recipientsApi } from "./index";
import { RecipientIdParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["recipient"],
	summary: "Delete a recipient",
	description:
		"Deletes the recipient and all their certificates (their public verification pages stop working). Deleted certificates still count toward plan usage.",
	path: "/{id}",
	middleware: [requirePermission("recipient", "delete")] as const,
	request: { params: RecipientIdParamSchema },
	responses: {
		204: { description: "Deleted" },
		...openApiErrorResponses,
	},
});

export const registerDeleteRecipient = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const { deletedRecipients } = await deleteRecipients(
			[c.req.valid("param").id],
			c.get("workspace").id,
			c.get("user").id,
		);
		if (deletedRecipients === 0) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Recipient not found" });
		}
		return c.body(null, 204);
	});
