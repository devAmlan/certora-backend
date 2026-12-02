import { and, eq, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { workspaceMemberPermission, workspaceRolePermission } from "@/drizzle/schema";
import type { ToggleablePermission } from "@/libs/rbac";
import type { DBOrTX } from "@/libs/types/db-types";
import type { WorkspaceRole } from "./workspace";

export type RolePermissionSetting = {
	role: WorkspaceRole;
	permission: ToggleablePermission;
	allowed: boolean;
};

export type MemberPermissionSetting = {
	userId: string;
	permission: ToggleablePermission;
	allowed: boolean;
};

/** The owner's role settings in a workspace (only the ones changed from the default). */
export async function findRoleSettings(
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<RolePermissionSetting[]> {
	return tx
		.select({
			role: workspaceRolePermission.role,
			permission: workspaceRolePermission.permission,
			allowed: workspaceRolePermission.allowed,
		})
		.from(workspaceRolePermission)
		.where(eq(workspaceRolePermission.workspaceId, workspaceId));
}

/** Per-person exceptions in a workspace; pass `userId` for one person's. */
export async function findMemberSettings(
	workspaceId: string,
	userId?: string,
	tx: DBOrTX = db,
): Promise<MemberPermissionSetting[]> {
	const conditions = [eq(workspaceMemberPermission.workspaceId, workspaceId)];
	if (userId) conditions.push(eq(workspaceMemberPermission.userId, userId));
	return tx
		.select({
			userId: workspaceMemberPermission.userId,
			permission: workspaceMemberPermission.permission,
			allowed: workspaceMemberPermission.allowed,
		})
		.from(workspaceMemberPermission)
		.where(and(...conditions));
}

/** Sets a role's permission (upsert). */
export async function setRolePermission(
	workspaceId: string,
	role: WorkspaceRole,
	permission: ToggleablePermission,
	allowed: boolean,
	tx: DBOrTX = db,
): Promise<void> {
	await tx
		.insert(workspaceRolePermission)
		.values({ workspaceId, role, permission, allowed })
		.onConflictDoUpdate({
			target: [
				workspaceRolePermission.workspaceId,
				workspaceRolePermission.role,
				workspaceRolePermission.permission,
			],
			set: { allowed, updatedAt: sql`NOW()` },
		});
}

/** Sets one person's exception (upsert), or removes it with `null` so they follow their role. */
export async function setMemberPermission(
	workspaceId: string,
	userId: string,
	permission: ToggleablePermission,
	allowed: boolean | null,
	tx: DBOrTX = db,
): Promise<void> {
	if (allowed === null) {
		await tx
			.delete(workspaceMemberPermission)
			.where(
				and(
					eq(workspaceMemberPermission.workspaceId, workspaceId),
					eq(workspaceMemberPermission.userId, userId),
					eq(workspaceMemberPermission.permission, permission),
				),
			);
		return;
	}
	await tx
		.insert(workspaceMemberPermission)
		.values({ workspaceId, userId, permission, allowed })
		.onConflictDoUpdate({
			target: [
				workspaceMemberPermission.workspaceId,
				workspaceMemberPermission.userId,
				workspaceMemberPermission.permission,
			],
			set: { allowed, updatedAt: sql`NOW()` },
		});
}
