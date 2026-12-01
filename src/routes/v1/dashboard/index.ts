import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerGetDashboardStats } from "./get-stats";

/** Dashboard numbers for the active workspace (`/v1/dashboard`). */
export const dashboardApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

dashboardApi.use(authMiddleware);
dashboardApi.use(activeWorkspaceMiddleware);
dashboardApi.use(cacheStatusMiddleware);

registerGetDashboardStats(dashboardApi);
