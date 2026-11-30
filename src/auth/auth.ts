import "dotenv/config";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, openAPI } from "better-auth/plugins";
import { db } from "@/drizzle/db";
import * as schema from "@/drizzle/schema";
import { getAllowedOrigins } from "@/libs/utils/cors-origins";
import { findAllForUser } from "@/repositories/workspace";
import { createWorkspaceWithOwner, defaultWorkspaceName } from "@/services/workspace-service";

const BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET;
if (!BETTER_AUTH_SECRET) {
	throw new Error("Missing required env var: BETTER_AUTH_SECRET");
}

export const auth = betterAuth({
	baseURL: process.env.BETTER_AUTH_URL,
	basePath: "/v1/api/auth",
	secret: BETTER_AUTH_SECRET,
	trustedOrigins: getAllowedOrigins(),
	database: drizzleAdapter(db, { provider: "pg", schema }),
	advanced: {
		database: { generateId: "uuid" },
	},
	emailAndPassword: {
		enabled: true,
		autoSignIn: true,
		minPasswordLength: 8,
		maxPasswordLength: 128,
	},
	session: {
		additionalFields: {
			activeWorkspaceId: { type: "string", required: false, input: false },
		},
	},
	databaseHooks: {
		user: {
			create: {
				// Every new user gets a workspace they own. If this fails the user still exists;
				// `ensureWorkspacesForUser` creates the workspace on their next authenticated request.
				after: async (user) => {
					try {
						await createWorkspaceWithOwner({
							userId: user.id,
							name: defaultWorkspaceName(user.name),
						});
					} catch (err) {
						console.error(`❌ [auth] failed to create default workspace for ${user.id}:`, err);
					}
				},
			},
		},
		session: {
			create: {
				// New sessions start in the user's first workspace.
				before: async (session) => {
					const [first] = await findAllForUser(session.userId);
					return { data: { ...session, activeWorkspaceId: first?.id ?? null } };
				},
			},
		},
	},
	plugins: [admin(), openAPI()],
});

export type AuthSession = typeof auth.$Infer.Session;
