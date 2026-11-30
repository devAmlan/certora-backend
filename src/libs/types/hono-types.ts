import type { AuthSession } from "@/auth/auth";
import type { WorkspaceWithRole } from "@/repositories/workspace";

export type HonoEnv = {
	Variables: {
		user: AuthSession["user"];
		session: AuthSession["session"];
		/** Active workspace with the caller's role; set by `activeWorkspaceMiddleware`. */
		workspace: WorkspaceWithRole;
		requestId: string;
	};
};
