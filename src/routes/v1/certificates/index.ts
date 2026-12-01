import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerGetCertificate } from "./get";
import { registerGetAllCertificates } from "./get-all";

/** Issued certificates in the active workspace (`/v1/certificates`). */
export const certificatesApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

certificatesApi.use(authMiddleware);
certificatesApi.use(activeWorkspaceMiddleware);
certificatesApi.use(cacheStatusMiddleware);

registerGetAllCertificates(certificatesApi);
registerGetCertificate(certificatesApi);
