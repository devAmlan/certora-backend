import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerGetWorkspace } from "./get";
import { registerGetWorkspaceOnboarding } from "./get-onboarding";
import { registerGetPermissions } from "./get-permissions";
import { registerGetWorkspaceUsage } from "./get-usage";
import { registerWorkspaceMembers } from "./members";
import { registerPatchWorkspace } from "./patch";
import { registerPutMemberPermissions } from "./put-member-permissions";
import { registerPutRolePermissions } from "./put-role-permissions";

/** The session's active workspace (`/v1/workspace`). */
export const workspaceApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

workspaceApi.use(authMiddleware);
workspaceApi.use(activeWorkspaceMiddleware);

registerGetWorkspace(workspaceApi);
registerGetWorkspaceUsage(workspaceApi);
registerGetWorkspaceOnboarding(workspaceApi);
registerPatchWorkspace(workspaceApi);
registerWorkspaceMembers(workspaceApi);
registerGetPermissions(workspaceApi);
registerPutRolePermissions(workspaceApi);
registerPutMemberPermissions(workspaceApi);
