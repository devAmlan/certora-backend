import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerDeleteRecipient } from "./delete";
import { registerGetRecipient } from "./get";
import { registerGetRecipientActivity } from "./get-activity";
import { registerGetAllRecipients } from "./get-all";
import { registerGetRecipientCertificates } from "./get-certificates";
import { registerPatchRecipient } from "./patch";
import { registerPostBulkDeleteRecipients } from "./post-bulk-delete";

/** People certificates were issued to, in the active workspace (`/v1/recipients`). */
export const recipientsApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

recipientsApi.use(authMiddleware);
recipientsApi.use(activeWorkspaceMiddleware);
recipientsApi.use(cacheStatusMiddleware);

// static paths before /{id}
registerGetAllRecipients(recipientsApi);
registerPostBulkDeleteRecipients(recipientsApi);
registerGetRecipient(recipientsApi);
registerPatchRecipient(recipientsApi);
registerDeleteRecipient(recipientsApi);
registerGetRecipientCertificates(recipientsApi);
registerGetRecipientActivity(recipientsApi);
