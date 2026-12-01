import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { registerGetAllGalleryTemplates } from "./get-all-templates";
import { registerGetGalleryCategories } from "./get-categories";
import { registerGetGalleryTemplate } from "./get-template";

/** Design gallery (`/v1/gallery`): global, read-only content; signed-in users only, no workspace. */
export const galleryApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

galleryApi.use(authMiddleware);
galleryApi.use(cacheStatusMiddleware);

registerGetGalleryCategories(galleryApi);
registerGetAllGalleryTemplates(galleryApi);
registerGetGalleryTemplate(galleryApi);
