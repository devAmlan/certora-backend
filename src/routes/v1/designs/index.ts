import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerDeleteDesign } from "./delete";
import { registerDuplicateDesign } from "./duplicate";
import { registerGetDesign } from "./get";
import { registerGetAllDesigns } from "./get-all";
import { registerPatchDesign } from "./patch";
import { registerPostDesign } from "./post";

/** Design templates in the active workspace (`/v1/designs`). */
export const designsApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

designsApi.use(authMiddleware);
designsApi.use(activeWorkspaceMiddleware);
designsApi.use(cacheStatusMiddleware);

registerGetAllDesigns(designsApi);
registerPostDesign(designsApi);
registerGetDesign(designsApi);
registerPatchDesign(designsApi);
registerDeleteDesign(designsApi);
registerDuplicateDesign(designsApi);
