import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerGetAllExports } from "./get-all";
import { registerGetExportDownload } from "./get-download";

/** Export History: the caller's own exports in the active workspace (`/v1/exports`). */
export const exportsApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

exportsApi.use(authMiddleware);
exportsApi.use(activeWorkspaceMiddleware);
exportsApi.use(cacheStatusMiddleware);

registerGetAllExports(exportsApi);
registerGetExportDownload(exportsApi);
