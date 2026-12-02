import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerDeleteAsset } from "./delete";
import { registerGetAllAssets } from "./get-all";
import { registerGetAssetFile } from "./get-file";
import { registerPostAsset } from "./post";

/** Images uploaded for designs (`/v1/assets`): upload, list, serve and delete, per workspace. */
export const assetsApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

assetsApi.use(authMiddleware);
assetsApi.use(activeWorkspaceMiddleware);

registerPostAsset(assetsApi);
registerGetAllAssets(assetsApi);
registerGetAssetFile(assetsApi);
registerDeleteAsset(assetsApi);
