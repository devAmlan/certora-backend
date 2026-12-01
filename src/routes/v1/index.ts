import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";
import { auth } from "@/auth/auth";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { getAllowedOrigins } from "@/libs/utils/cors-origins";
import { authApi } from "./auth";
import { certificateTemplatesApi } from "./certificate-templates";
import { certificatesApi } from "./certificates";
import { dashboardApi } from "./dashboard";
import { designsApi } from "./designs";
import { eventsApi } from "./events";
import { galleryApi } from "./gallery";
import { issuancesApi } from "./issuances";
import { publicApi } from "./public";
import { workspaceApi } from "./workspace";
import { workspacesApi } from "./workspaces";

export const api = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

// better-auth's own handler (password reset, OAuth callbacks, etc. later on).
api.use(
	"/api/auth/*",
	cors({
		origin: getAllowedOrigins(),
		credentials: true,
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
		allowHeaders: ["Content-Type", "Authorization"],
	}),
);
api.on(["GET", "POST", "PUT", "DELETE"], "/api/auth/*", (c) => auth.handler(c.req.raw));

api.route("/auth", authApi);
api.route("/workspaces", workspacesApi);
api.route("/workspace", workspaceApi);
api.route("/designs", designsApi);
api.route("/certificate-templates", certificateTemplatesApi);
api.route("/gallery", galleryApi);
api.route("/issuances", issuancesApi);
api.route("/certificates", certificatesApi);
api.route("/public", publicApi);
api.route("/events", eventsApi);
api.route("/dashboard", dashboardApi);

// Docs must be registered after all routes.
api.doc("/openapi", {
	openapi: "3.1.0",
	info: { title: "Certora API", version: "1.0.0" },
	servers: [{ url: "/v1" }],
	tags: [
		{ name: "auth", description: "Sign up, sign in, sign out and the current user" },
		{ name: "events", description: "Live workspace updates over Server-Sent Events" },
		{ name: "dashboard", description: "Issuing overview: issued and downloaded certificates" },
		{ name: "workspace", description: "Workspaces (tenants): list, switch and edit settings" },
		{
			name: "design",
			description: "Design templates: the visual layout certificates are rendered from",
		},
	],
});
api.get("/docs", Scalar({ url: "/v1/openapi" }));
