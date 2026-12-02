import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";
import { auth } from "@/auth/auth";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { getAllowedOrigins } from "@/libs/utils/cors-origins";
import { activityApi } from "./activity";
import { assetsApi } from "./assets";
import { authApi } from "./auth";
import { certificateTemplatesApi } from "./certificate-templates";
import { certificatesApi } from "./certificates";
import { dashboardApi } from "./dashboard";
import { designsApi } from "./designs";
import { eventsApi } from "./events";
import { exportsApi } from "./exports";
import { galleryApi } from "./gallery";
import { issuancesApi } from "./issuances";
import { publicApi } from "./public";
import { recipientsApi } from "./recipients";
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
api.route("/assets", assetsApi);
api.route("/certificate-templates", certificateTemplatesApi);
api.route("/gallery", galleryApi);
api.route("/issuances", issuancesApi);
api.route("/certificates", certificatesApi);
api.route("/public", publicApi);
api.route("/events", eventsApi);
api.route("/dashboard", dashboardApi);
api.route("/activity", activityApi);
api.route("/exports", exportsApi);
api.route("/recipients", recipientsApi);

// Docs must be registered after all routes.
api.doc("/openapi", {
	openapi: "3.1.0",
	info: { title: "Certora API", version: "1.0.0" },
	servers: [{ url: "/v1" }],
	tags: [
		{ name: "auth", description: "Sign up, sign in, sign out and the current user" },
		{ name: "events", description: "Live workspace updates over Server-Sent Events" },
		{ name: "dashboard", description: "Issuing overview: issued and downloaded certificates" },
		{
			name: "activity",
			description: "Recent activity: what the team did to certificates, and follow-up actions",
		},
		{
			name: "recipient",
			description: "People certificates were issued to: list, profile, rename, delete",
		},
		{ name: "export", description: "Export History: re-download files you exported" },
		{ name: "asset", description: "Images uploaded for designs: upload, list and serve" },
		{ name: "workspace", description: "Workspaces (tenants): list, switch and edit settings" },
		{
			name: "design",
			description: "Design templates: the visual layout certificates are rendered from",
		},
	],
});
api.get("/docs", Scalar({ url: "/v1/openapi" }));
