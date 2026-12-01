import type { Context } from "hono";
import { can } from "@/libs/rbac";
import type { HonoEnv } from "@/libs/types/hono-types";
import type { DesignViewer } from "@/repositories/design";

/** The caller as a design viewer: workspace scope plus whether their role sees private designs. */
export function designViewer(c: Context<HonoEnv>): DesignViewer {
	const workspace = c.get("workspace");
	return {
		workspaceId: workspace.id,
		userId: c.get("user").id,
		canViewPrivate: can(workspace.role, "design", "viewPrivate"),
	};
}
