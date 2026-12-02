import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { deleteRecipients } from "@/services/recipient-service";
import type { recipientsApi } from "./index";
import { BulkDeleteRecipientsResponseSchema, BulkDeleteRecipientsSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["recipient"],
	summary: "Delete recipients",
	description:
		"Same as deleting each one: recipients and all their certificates. Unknown or already-deleted ids are skipped.",
	path: "/bulk-delete",
	middleware: [requirePermission("recipient", "delete")] as const,
	request: {
		body: {
			description: "Recipients to delete",
			required: true,
			content: { "application/json": { schema: BulkDeleteRecipientsSchema } },
		},
	},
	responses: {
		200: {
			description: "How many recipients and certificates were deleted",
			content: { "application/json": { schema: BulkDeleteRecipientsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostBulkDeleteRecipients = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		return c.json(await deleteRecipients(ids, c.get("workspace").id, c.get("user").id), 200);
	});
