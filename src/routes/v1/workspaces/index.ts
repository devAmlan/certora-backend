import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { registerPostActivateWorkspace } from "./activate";
import { registerGetAllWorkspaces } from "./get-all";

/** Workspaces the caller belongs to (`/v1/workspaces`): the team switcher. */
export const workspacesApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

workspacesApi.use(authMiddleware);

registerGetAllWorkspaces(workspacesApi);
registerPostActivateWorkspace(workspacesApi);
