import { relations } from "drizzle-orm";
import { account } from "../_accounts/account";
import { session } from "../_auth/session";
import { user } from "../_users/user";
import { design } from "../design/design";
import { workspace } from "../workspace/workspace";
import { workspaceMember } from "../workspace/workspace-member";

export const userRelations = relations(user, ({ many }) => ({
	sessions: many(session),
	accounts: many(account),
	workspaceMemberships: many(workspaceMember),
}));

export const sessionRelations = relations(session, ({ one }) => ({
	user: one(user, { fields: [session.userId], references: [user.id] }),
	activeWorkspace: one(workspace, {
		fields: [session.activeWorkspaceId],
		references: [workspace.id],
	}),
}));

export const accountRelations = relations(account, ({ one }) => ({
	user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const workspaceRelations = relations(workspace, ({ many }) => ({
	members: many(workspaceMember),
	designs: many(design),
}));

export const designRelations = relations(design, ({ one }) => ({
	workspace: one(workspace, { fields: [design.workspaceId], references: [workspace.id] }),
	createdBy: one(user, { fields: [design.createdById], references: [user.id] }),
}));

export const workspaceMemberRelations = relations(workspaceMember, ({ one }) => ({
	workspace: one(workspace, {
		fields: [workspaceMember.workspaceId],
		references: [workspace.id],
	}),
	user: one(user, { fields: [workspaceMember.userId], references: [user.id] }),
}));
