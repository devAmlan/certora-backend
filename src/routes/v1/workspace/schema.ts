import { z } from "@hono/zod-openapi";

export const WorkspaceSchema = z
	.object({
		id: z
			.uuid()
			.openapi({ description: "Workspace id", example: "7d4e2c1a-0b9f-4f3e-a1d2-5c6b7a8e9f00" }),
		name: z
			.string()
			.openapi({ description: "Workspace name, used for [issuer.name]", example: "amlan's work" }),
		plan: z
			.enum(["free", "pro", "business"])
			.openapi({ description: "Subscription plan", example: "free" }),
		role: z
			.enum(["owner", "admin", "member", "designer"])
			.openapi({ description: "Caller's role in this workspace", example: "owner" }),
		supportEmail: z
			.email()
			.nullable()
			.openapi({ description: "Used for [issuer.support_email]", example: null }),
	})
	.openapi("Workspace");

export const WorkspaceResponseSchema = WorkspaceSchema;

export const PatchWorkspaceSchema = z
	.object({
		name: z
			.string()
			.trim()
			.min(1)
			.max(100)
			.openapi({ description: "Workspace name, 1–100 characters", example: "Acme Academy" }),
		supportEmail: z
			.email()
			.max(254)
			.transform((email) => email.toLowerCase())
			.nullable()
			.openapi({
				description: "Support email shown to recipients; null clears it",
				example: "support@acme.example",
			}),
	})
	.partial()
	.openapi("PatchWorkspace");

export const WorkspaceUsageResponseSchema = z
	.object({
		certificates: z
			.object({
				used: z
					.number()
					.int()
					.openapi({ description: "Certificates issued this period", example: 0 }),
				limit: z.number().int().nullable().openapi({
					description: "Certificates allowed per period; null means no limit",
					example: 250,
				}),
				period: z.literal("year").openapi({ description: "Usage period", example: "year" }),
				resetsAt: z.iso.datetime().openapi({
					description: "When usage resets (start of next calendar year, UTC)",
					example: "2027-01-01T00:00:00.000Z",
				}),
			})
			.openapi({ description: "Certificate usage against the plan limit" }),
		plan: z
			.enum(["free", "pro", "business"])
			.openapi({ description: "Subscription plan", example: "free" }),
	})
	.openapi("WorkspaceUsage");

export const OnboardingStepSchema = z
	.object({
		id: z
			.enum(["create_design", "create_certificate_template", "issue_certificate"])
			.openapi({ description: "Step id", example: "create_design" }),
		label: z.string().openapi({ description: "Step label", example: "Create a design" }),
		isDone: z.boolean().openapi({ description: "Whether the step is complete", example: false }),
	})
	.openapi("OnboardingStep");

export const OnboardingResponseSchema = z
	.object({
		percentComplete: z
			.number()
			.int()
			.min(0)
			.max(100)
			.openapi({ description: "Share of steps done, 0–100", example: 33 }),
		steps: OnboardingStepSchema.array().openapi({ description: "Steps in display order" }),
	})
	.openapi("Onboarding");

const MemberRoleSchema = z
	.enum(["owner", "admin", "member", "designer"])
	.openapi({ description: "Role in this workspace", example: "admin" });

const TeammateRoleSchema = z
	.enum(["admin", "member", "designer"])
	.openapi({ description: "admin, member or designer (there is one owner)", example: "admin" });

export const MemberSchema = z
	.object({
		userId: z
			.uuid()
			.openapi({ description: "User id", example: "3f2a1b0c-9d8e-4f7a-b6c5-d4e3f2a1b0c9" }),
		name: z.string().openapi({ description: "Name", example: "Kavya Reddy" }),
		email: z.string().openapi({ description: "Sign-in email", example: "kavya@example.com" }),
		role: MemberRoleSchema,
		joinedAt: z.iso
			.datetime()
			.openapi({ description: "Joined (UTC)", example: "2026-12-01T10:00:00.000Z" }),
	})
	.openapi("WorkspaceMember");

export const MemberListResponseSchema = z
	.object({
		data: MemberSchema.array().openapi({ description: "Owners first, then by join date" }),
	})
	.openapi("WorkspaceMemberList");

export const AddMemberSchema = z
	.object({
		name: z
			.string()
			.trim()
			.min(1)
			.max(100)
			.openapi({ description: "Teammate's name", example: "Kavya Reddy" }),
		email: z
			.email()
			.max(254)
			.openapi({ description: "Their sign-in email", example: "kavya@example.com" }),
		password: z.string().min(8).max(128).openapi({
			description:
				"Password they sign in with (8–128 characters). Ignored if the email already has an account.",
			example: "a-long-temporary-password",
		}),
		role: TeammateRoleSchema,
	})
	.openapi("AddWorkspaceMember");

export const AddMemberResponseSchema = z
	.object({
		member: MemberSchema,
		accountCreated: z.boolean().openapi({
			description:
				"false: the email already had an account, which was added (its password is unchanged)",
			example: true,
		}),
	})
	.openapi("AddWorkspaceMemberResult");

export const PatchMemberSchema = z
	.object({ role: TeammateRoleSchema })
	.openapi("PatchWorkspaceMember");

export const MemberIdParamSchema = z.object({
	userId: z.uuid().openapi({
		description: "Member's user id",
		example: "3f2a1b0c-9d8e-4f7a-b6c5-d4e3f2a1b0c9",
		param: { name: "userId", in: "path" },
	}),
});

const PermissionFlagSchema = z.boolean().openapi({ description: "Allowed", example: true });

/** One flag per switchable permission (see `libs/rbac/toggleable.ts`). */
export const PermissionMapSchema = z
	.object({ "certificate.export": PermissionFlagSchema })
	.openapi("PermissionMap");

export const PermissionSettingsResponseSchema = z
	.object({
		permissions: z
			.array(
				z.object({
					key: z
						.enum(["certificate.export"])
						.openapi({ description: "Permission key", example: "certificate.export" }),
					label: z
						.string()
						.openapi({ description: "Name to show", example: "Export & download certificates" }),
					description: z
						.string()
						.openapi({ description: "What it covers", example: "Bulk export, single downloads…" }),
				}),
			)
			.openapi({ description: "Permissions the owner can switch" }),
		roles: z
			.object({
				owner: PermissionMapSchema,
				admin: PermissionMapSchema,
				member: PermissionMapSchema,
				designer: PermissionMapSchema,
			})
			.openapi({ description: "Each role's setting (the owner's is always on)" }),
		members: z
			.array(
				z.object({
					userId: z.uuid().openapi({
						description: "Member's user id",
						example: "3f2a1b0c-9d8e-4f7a-b6c5-d4e3f2a1b0c9",
					}),
					overrides: PermissionMapSchema.partial().openapi({
						description: "Exceptions that win over the role; missing = follows the role",
					}),
				}),
			)
			.openapi({ description: "People with exceptions" }),
	})
	.openapi("PermissionSettings");

export const RoleParamSchema = z.object({
	role: TeammateRoleSchema.openapi({ param: { name: "role", in: "path" } }),
});

export const PutRolePermissionsSchema = PermissionMapSchema.partial().openapi("PutRolePermissions");

export const PutMemberPermissionsSchema = z
	.object({
		"certificate.export": z.boolean().nullable().optional().openapi({
			description: "true = allowed, false = blocked, null = follow their role",
			example: false,
		}),
	})
	.openapi("PutMemberPermissions");
