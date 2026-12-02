import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerGetAllActivity } from "./get-all";
import { registerGetActivityCertificates } from "./get-certificates";
import { registerGetActivityUnread } from "./get-unread";
import { registerPostActivityActions } from "./post-actions";
import { registerPostActivitySeen } from "./post-seen";

/** The active workspace's recent activity and the follow-up actions on it (`/v1/activity`). */
export const activityApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

activityApi.use(authMiddleware);
activityApi.use(activeWorkspaceMiddleware);

registerGetAllActivity(activityApi);
registerGetActivityUnread(activityApi);
registerPostActivitySeen(activityApi);
registerGetActivityCertificates(activityApi);
registerPostActivityActions(activityApi);
