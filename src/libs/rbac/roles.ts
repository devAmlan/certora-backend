import type { workspaceRole } from "@/drizzle/schema";

/** A member's role inside one workspace (`workspace_member.role`). */
export type WorkspaceRole = (typeof workspaceRole.enumValues)[number];

/** All workspace roles, highest first: `owner` > `admin` > `member` > `designer` (view-only for now). */
export const WORKSPACE_ROLES = [
	"owner",
	"admin",
	"member",
	"designer",
] as const satisfies readonly WorkspaceRole[];

/** Role given to someone added to a workspace without an explicit role (DB default). */
export const DEFAULT_WORKSPACE_ROLE: WorkspaceRole = "member";

/** Role given to the user who creates a workspace (on sign-up). */
export const CREATOR_WORKSPACE_ROLE: WorkspaceRole = "owner";
