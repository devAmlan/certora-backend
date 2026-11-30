import { z } from "@hono/zod-openapi";
import { WorkspaceSchema } from "@/routes/v1/workspace/schema";

export const WorkspaceListResponseSchema = z
	.object({
		data: WorkspaceSchema.array().openapi({
			description: "Workspaces the caller belongs to, oldest membership first",
		}),
	})
	.openapi("WorkspaceList");

export const WorkspaceIdParamSchema = z.object({
	workspaceId: z.uuid().openapi({
		description: "Workspace id",
		example: "7d4e2c1a-0b9f-4f3e-a1d2-5c6b7a8e9f00",
		param: { name: "workspaceId", in: "path" },
	}),
});
