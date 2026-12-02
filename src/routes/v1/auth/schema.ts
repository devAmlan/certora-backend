import { z } from "@hono/zod-openapi";
import { WorkspaceSchema } from "@/routes/v1/workspace/schema";

export const UserSchema = z
	.object({
		id: z
			.uuid()
			.openapi({ description: "User id", example: "2b1f6c0e-8a4d-4c55-9f0a-3e7d2a1b9c44" }),
		name: z.string().openapi({ description: "Display name", example: "Amlan" }),
		email: z
			.email()
			.openapi({ description: "Email address (lowercase)", example: "amlan@example.com" }),
		createdAt: z.iso
			.datetime()
			.openapi({ description: "When the user signed up", example: "2026-11-30T09:00:00.000Z" }),
	})
	.openapi("User");

export const SignUpSchema = z
	.object({
		name: z
			.string()
			.trim()
			.min(1)
			.max(100)
			.openapi({ description: "Display name", example: "Amlan" }),
		email: z
			.email()
			.max(254)
			.transform((email) => email.toLowerCase())
			.openapi({ description: "Email address; stored lowercase", example: "amlan@example.com" }),
		password: z
			.string()
			.min(8)
			.max(128)
			.openapi({ description: "Password, 8–128 characters", example: "correct-horse-battery" }),
	})
	.openapi("SignUp");

export const SignInSchema = z
	.object({
		email: z
			.email()
			.max(254)
			.transform((email) => email.toLowerCase())
			.openapi({ description: "Email address", example: "amlan@example.com" }),
		password: z
			.string()
			.min(1)
			.max(128)
			.openapi({ description: "Password", example: "correct-horse-battery" }),
	})
	.openapi("SignIn");

export const SignUpResponseSchema = z
	.object({
		user: UserSchema,
		workspace: WorkspaceSchema,
	})
	.openapi("SignUpResponse");

export const SignInResponseSchema = z
	.object({
		user: UserSchema,
		workspaces: WorkspaceSchema.array(),
	})
	.openapi("SignInResponse");

export const MeResponseSchema = SignInResponseSchema.extend({
	activeWorkspaceId: z.uuid().openapi({
		description: "Workspace the session is currently working in",
		example: "7d4e2c1a-0b9f-4f3e-a1d2-5c6b7a8e9f00",
	}),
	permissions: z.record(z.string(), z.boolean()).openapi({
		description:
			'Everything the caller may do in the active workspace, keyed "resource.action" (every resource and action of the role matrix, with the owner\'s switchable settings applied). The API enforces the same rules.',
		example: { "certificate.view": true, "certificate.approve": false, "certificate.export": true },
	}),
}).openapi("MeResponse");

export const ChangePasswordSchema = z
	.object({
		currentPassword: z
			.string()
			.min(1)
			.max(128)
			.openapi({ description: "The password they sign in with now", example: "old-password" }),
		newPassword: z
			.string()
			.min(8)
			.max(128)
			.openapi({ description: "8–128 characters", example: "a-new-long-password" }),
	})
	.openapi("ChangePassword");
