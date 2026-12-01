import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { user, workspaceMember } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";
import type { WorkspaceRole } from "./workspace";

export type WorkspaceMember = {
	userId: string;
	name: string;
	email: string;
	role: WorkspaceRole;
	joinedAt: Date;
};

const memberColumns = {
	userId: workspaceMember.userId,
	name: user.name,
	email: user.email,
	role: workspaceMember.role,
	joinedAt: workspaceMember.createdAt,
};

/** Everyone in the workspace: owners first, then by when they joined. */
export async function listMembers(
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<WorkspaceMember[]> {
	return tx
		.select(memberColumns)
		.from(workspaceMember)
		.innerJoin(user, eq(user.id, workspaceMember.userId))
		.where(eq(workspaceMember.workspaceId, workspaceId))
		.orderBy(
			sql`CASE ${workspaceMember.role} WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'member' THEN 2 ELSE 3 END`,
			asc(workspaceMember.createdAt),
			asc(user.name),
		);
}

export async function findMember(
	workspaceId: string,
	userId: string,
	tx: DBOrTX = db,
): Promise<WorkspaceMember | null> {
	const [row] = await tx
		.select(memberColumns)
		.from(workspaceMember)
		.innerJoin(user, eq(user.id, workspaceMember.userId))
		.where(and(eq(workspaceMember.workspaceId, workspaceId), eq(workspaceMember.userId, userId)));
	return row ?? null;
}

export async function updateMemberRole(
	workspaceId: string,
	userId: string,
	role: WorkspaceRole,
	tx: DBOrTX = db,
): Promise<boolean> {
	const rows = await tx
		.update(workspaceMember)
		.set({ role, updatedAt: sql`NOW()` })
		.where(and(eq(workspaceMember.workspaceId, workspaceId), eq(workspaceMember.userId, userId)))
		.returning({ userId: workspaceMember.userId });
	return rows.length > 0;
}

export async function removeMember(
	workspaceId: string,
	userId: string,
	tx: DBOrTX = db,
): Promise<boolean> {
	const rows = await tx
		.delete(workspaceMember)
		.where(and(eq(workspaceMember.workspaceId, workspaceId), eq(workspaceMember.userId, userId)))
		.returning({ userId: workspaceMember.userId });
	return rows.length > 0;
}
