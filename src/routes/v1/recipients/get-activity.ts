import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findForRecipient } from "@/repositories/certificate-event";
import { findById } from "@/repositories/recipient";
import type { recipientsApi } from "./index";
import {
	ActivityQuerySchema,
	PaginatedActivityResponseSchema,
	RecipientIdParamSchema,
} from "./schema";
import { toActivityResponse } from "./serialize";

const route = createRoute({
	method: "get",
	tags: ["recipient"],
	summary: "A recipient's activity",
	description:
		"What the recipient did with their certificates, newest first. Only downloads from the public page are recorded so far.",
	path: "/{id}/activity",
	middleware: [requirePermission("recipient", "view")] as const,
	request: { params: RecipientIdParamSchema, query: ActivityQuerySchema },
	responses: {
		200: {
			description: "A page of activity",
			content: { "application/json": { schema: PaginatedActivityResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetRecipientActivity = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		const query = c.req.valid("query");
		const workspaceId = c.get("workspace").id;
		if (!(await findById(id, workspaceId))) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Recipient not found" });
		}
		const { data, total } = await findForRecipient(id, workspaceId, {
			limit: query.limit,
			offset: query.offset,
			type: query.type,
			from: query.from ? new Date(query.from) : undefined,
			to: query.to ? new Date(query.to) : undefined,
		});
		return c.json(
			{
				data: data.map(toActivityResponse),
				pagination: { limit: query.limit, offset: query.offset, total },
			},
			200,
		);
	});
