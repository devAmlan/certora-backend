import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerGetEvents } from "./get";

/** Live updates for the active workspace (`/v1/events`, Server-Sent Events). */
export const eventsApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

eventsApi.use(authMiddleware);
eventsApi.use(activeWorkspaceMiddleware);

registerGetEvents(eventsApi);
