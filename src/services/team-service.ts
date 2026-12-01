import { hashPassword } from "better-auth/crypto";
import { db } from "@/drizzle/db";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { createCredentialUser, findByEmail } from "@/repositories/user";
import {
	addMember,
	findMember,
	removeMember,
	updateMemberRole,
	type WorkspaceMember,
} from "@/repositories/workspace";

/** Roles an owner can give a teammate; ownership isn't transferable yet. */
export type TeammateRole = "admin" | "member" | "designer";

export type AddTeammateInput = {
	name: string;
	email: string;
	password: string;
	role: TeammateRole;
};

function conflict(message: string): OpenStatusApiError {
	return new OpenStatusApiError({ code: "CONFLICT", message });
}

/**
 * Adds a teammate without email: creates their account with the password the owner chose (they
 * sign in with it), or, if an account with that email already exists, adds that account to the
 * workspace and leaves its password alone. New accounts get no personal workspace, so they land
 * in this one.
 */
export async function addTeammate(
	workspaceId: string,
	input: AddTeammateInput,
): Promise<{ member: WorkspaceMember; accountCreated: boolean }> {
	const email = input.email.trim().toLowerCase();
	// hash outside the transaction: it is deliberately slow
	const passwordHash = await hashPassword(input.password);
	return db.transaction(async (tx) => {
		const existing = await findByEmail(email, tx);
		if (existing && (await findMember(workspaceId, existing.id, tx))) {
			throw conflict("This person is already in the workspace");
		}
		const user =
			existing ??
			(await createCredentialUser({ name: input.name.trim(), email, passwordHash }, tx));
		await addMember({ workspaceId, userId: user.id, role: input.role }, tx);
		const member = await findMember(workspaceId, user.id, tx);
		if (!member) throw new Error(`Failed to add ${user.id} to workspace ${workspaceId}`);
		return { member, accountCreated: !existing };
	});
}

/** Changing or removing the owner (or yourself) isn't allowed; there is always one owner. */
async function editableTeammate(
	workspaceId: string,
	userId: string,
	callerId: string,
): Promise<WorkspaceMember> {
	const member = await findMember(workspaceId, userId);
	if (!member) throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Member not found" });
	if (userId === callerId) throw conflict("You can't change your own role or remove yourself");
	if (member.role === "owner") throw conflict("The workspace owner can't be changed or removed");
	return member;
}

export async function changeTeammateRole(
	workspaceId: string,
	userId: string,
	role: TeammateRole,
	callerId: string,
): Promise<WorkspaceMember> {
	await editableTeammate(workspaceId, userId, callerId);
	await updateMemberRole(workspaceId, userId, role);
	const member = await findMember(workspaceId, userId);
	if (!member) throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Member not found" });
	return member;
}

/**
 * Removes a teammate from the workspace. Their account stays (they may belong to other
 * workspaces); their open sessions switch away from this workspace on their next request.
 */
export async function removeTeammate(
	workspaceId: string,
	userId: string,
	callerId: string,
): Promise<void> {
	await editableTeammate(workspaceId, userId, callerId);
	await removeMember(workspaceId, userId);
}
