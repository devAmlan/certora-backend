import { db } from "@/drizzle/db";
import type { DBOrTX } from "@/libs/types/db-types";
import { setActiveWorkspace } from "@/repositories/session";
import {
	addMember,
	create,
	findAllForUser,
	findForMember,
	type WorkspaceWithRole,
} from "@/repositories/workspace";

export function defaultWorkspaceName(userName: string): string {
	return `${userName.trim() || "My"}'s work`;
}

/** Creates a workspace and makes the user its owner, in one transaction. */
export async function createWorkspaceWithOwner(
	{ userId, name }: { userId: string; name: string },
	tx?: DBOrTX,
): Promise<WorkspaceWithRole> {
	const run = async (inner: DBOrTX) => {
		const row = await create({ name }, inner);
		await addMember({ workspaceId: row.id, userId, role: "owner" }, inner);
		return {
			id: row.id,
			name: row.name,
			plan: row.plan,
			role: "owner" as const,
			supportEmail: row.supportEmail,
		};
	};
	return tx ? run(tx) : db.transaction(run);
}

/**
 * Returns the user's workspaces. If the user has none (e.g. the post-sign-up hook failed),
 * creates their default workspace first so every signed-in user always has one.
 */
export async function ensureWorkspacesForUser(user: {
	id: string;
	name: string;
}): Promise<WorkspaceWithRole[]> {
	const existing = await findAllForUser(user.id);
	if (existing.length > 0) return existing;

	console.log(`🔄 [workspace] user ${user.id} has no workspace; creating default`);
	const created = await createWorkspaceWithOwner({
		userId: user.id,
		name: defaultWorkspaceName(user.name),
	});
	return [created];
}

/**
 * The workspace the session is working in, with the user's role.
 * If the session has none, or the user is no longer a member of it, falls back to the user's
 * first workspace (creating one if needed) and saves that on the session.
 */
export async function resolveActiveWorkspace(
	user: { id: string; name: string },
	session: { id: string; activeWorkspaceId?: string | null },
): Promise<WorkspaceWithRole> {
	if (session.activeWorkspaceId) {
		const active = await findForMember(session.activeWorkspaceId, user.id);
		if (active) return active;
	}

	const [first] = await ensureWorkspacesForUser(user);
	if (!first) throw new Error(`User ${user.id} has no workspace`);
	await setActiveWorkspace(session.id, first.id);
	return first;
}
