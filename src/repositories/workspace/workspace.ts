import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { workspace, workspaceMember } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type WorkspacePlan = (typeof workspace.$inferSelect)["plan"];
export type WorkspaceRole = (typeof workspaceMember.$inferSelect)["role"];

export type WorkspaceCreateData = {
	name: string;
	plan?: WorkspacePlan;
	supportEmail?: string | null;
};

export type WorkspaceUpdateData = Partial<Omit<WorkspaceCreateData, "plan">>;

export type WorkspaceMemberCreateData = {
	workspaceId: string;
	userId: string;
	role: WorkspaceRole;
};

/** A workspace as seen by one member: includes that member's role. */
export type WorkspaceWithRole = {
	id: string;
	name: string;
	plan: WorkspacePlan;
	role: WorkspaceRole;
	supportEmail: string | null;
};

export async function create(data: WorkspaceCreateData, tx: DBOrTX = db) {
	const [row] = await tx.insert(workspace).values(data).returning();
	if (!row) throw new Error("Failed to create workspace");
	return row;
}

export async function addMember(data: WorkspaceMemberCreateData, tx: DBOrTX = db) {
	const [row] = await tx.insert(workspaceMember).values(data).onConflictDoNothing().returning();
	return row ?? null;
}

/** Non-archived workspaces the user belongs to, oldest membership first. */
export async function findAllForUser(
	userId: string,
	tx: DBOrTX = db,
): Promise<WorkspaceWithRole[]> {
	return tx
		.select(workspaceWithRoleColumns)
		.from(workspaceMember)
		.innerJoin(workspace, eq(workspace.id, workspaceMember.workspaceId))
		.where(and(eq(workspaceMember.userId, userId), eq(workspace.isArchived, false)))
		.orderBy(asc(workspaceMember.createdAt), asc(workspace.id));
}

/** Selected columns shared by every "workspace as seen by a member" query. */
const workspaceWithRoleColumns = {
	id: workspace.id,
	name: workspace.name,
	plan: workspace.plan,
	role: workspaceMember.role,
	supportEmail: workspace.supportEmail,
};

export async function findById(id: string, tx: DBOrTX = db) {
	const [row] = await tx
		.select()
		.from(workspace)
		.where(and(eq(workspace.id, id), eq(workspace.isArchived, false)));
	return row ?? null;
}

/** The workspace with the user's role in it, or `null` if it is archived or the user is not a member. */
export async function findForMember(
	workspaceId: string,
	userId: string,
	tx: DBOrTX = db,
): Promise<WorkspaceWithRole | null> {
	const [row] = await tx
		.select(workspaceWithRoleColumns)
		.from(workspaceMember)
		.innerJoin(workspace, eq(workspace.id, workspaceMember.workspaceId))
		.where(
			and(
				eq(workspaceMember.workspaceId, workspaceId),
				eq(workspaceMember.userId, userId),
				eq(workspace.isArchived, false),
			),
		);
	return row ?? null;
}

/** Updates a non-archived workspace; returns `null` if it does not exist. */
export async function updateIfExists(id: string, data: WorkspaceUpdateData, tx: DBOrTX = db) {
	const [row] = await tx
		.update(workspace)
		.set({ ...data, updatedAt: sql`NOW()` })
		.where(and(eq(workspace.id, id), eq(workspace.isArchived, false)))
		.returning();
	return row ?? null;
}
