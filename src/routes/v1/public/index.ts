import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { registerGetBuiltinAsset } from "./get-builtin-asset";

/** Unauthenticated endpoints (`/v1/public`). */
export const publicApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

registerGetBuiltinAsset(publicApi);
