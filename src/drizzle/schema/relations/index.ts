import { relations } from "drizzle-orm";
import { account } from "../_accounts/account";
import { session } from "../_auth/session";
import { user } from "../_users/user";
import { certificate } from "../certificate/certificate";
import { certificateTemplate } from "../certificate-template/certificate-template";
import { certificateTemplateDesign } from "../certificate-template/certificate-template-design";
import { design } from "../design/design";
import { issuance, issuanceColumn, issuanceJob, issuanceRow } from "../issuance/issuance";
import { recipient } from "../recipient/recipient";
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
	certificateTemplates: many(certificateTemplate),
}));

export const designRelations = relations(design, ({ one, many }) => ({
	workspace: one(workspace, { fields: [design.workspaceId], references: [workspace.id] }),
	createdBy: one(user, { fields: [design.createdById], references: [user.id] }),
	certificateTemplates: many(certificateTemplateDesign),
}));

export const certificateTemplateRelations = relations(certificateTemplate, ({ one, many }) => ({
	workspace: one(workspace, {
		fields: [certificateTemplate.workspaceId],
		references: [workspace.id],
	}),
	createdBy: one(user, { fields: [certificateTemplate.createdById], references: [user.id] }),
	designs: many(certificateTemplateDesign),
}));

export const certificateTemplateDesignRelations = relations(
	certificateTemplateDesign,
	({ one }) => ({
		certificateTemplate: one(certificateTemplate, {
			fields: [certificateTemplateDesign.certificateTemplateId],
			references: [certificateTemplate.id],
		}),
		design: one(design, { fields: [certificateTemplateDesign.designId], references: [design.id] }),
	}),
);

export const workspaceMemberRelations = relations(workspaceMember, ({ one }) => ({
	workspace: one(workspace, {
		fields: [workspaceMember.workspaceId],
		references: [workspace.id],
	}),
	user: one(user, { fields: [workspaceMember.userId], references: [user.id] }),
}));

export const recipientRelations = relations(recipient, ({ one, many }) => ({
	workspace: one(workspace, { fields: [recipient.workspaceId], references: [workspace.id] }),
	certificates: many(certificate),
}));

export const issuanceRelations = relations(issuance, ({ one, many }) => ({
	workspace: one(workspace, { fields: [issuance.workspaceId], references: [workspace.id] }),
	certificateTemplate: one(certificateTemplate, {
		fields: [issuance.certificateTemplateId],
		references: [certificateTemplate.id],
	}),
	design: one(design, { fields: [issuance.designId], references: [design.id] }),
	columns: many(issuanceColumn),
	rows: many(issuanceRow),
	job: one(issuanceJob),
}));

export const issuanceColumnRelations = relations(issuanceColumn, ({ one }) => ({
	issuance: one(issuance, { fields: [issuanceColumn.issuanceId], references: [issuance.id] }),
}));

export const issuanceRowRelations = relations(issuanceRow, ({ one }) => ({
	issuance: one(issuance, { fields: [issuanceRow.issuanceId], references: [issuance.id] }),
}));

export const issuanceJobRelations = relations(issuanceJob, ({ one }) => ({
	issuance: one(issuance, { fields: [issuanceJob.issuanceId], references: [issuance.id] }),
}));

export const certificateRelations = relations(certificate, ({ one }) => ({
	workspace: one(workspace, { fields: [certificate.workspaceId], references: [workspace.id] }),
	recipient: one(recipient, { fields: [certificate.recipientId], references: [recipient.id] }),
	certificateTemplate: one(certificateTemplate, {
		fields: [certificate.certificateTemplateId],
		references: [certificateTemplate.id],
	}),
	issuance: one(issuance, { fields: [certificate.issuanceId], references: [issuance.id] }),
	design: one(design, { fields: [certificate.designId], references: [design.id] }),
}));
