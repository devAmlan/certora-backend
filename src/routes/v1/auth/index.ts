import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { registerPostChangePassword } from "./change-password";
import { registerGetMe } from "./me";
import { registerPostSignIn } from "./sign-in";
import { registerPostSignOut } from "./sign-out";
import { registerPostSignUp } from "./sign-up";

/** Public module: sign-up/sign-in/sign-out need no session; `/me` applies authMiddleware itself. */
export const authApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

registerPostSignUp(authApi);
registerPostSignIn(authApi);
registerPostSignOut(authApi);
registerGetMe(authApi);
registerPostChangePassword(authApi);
