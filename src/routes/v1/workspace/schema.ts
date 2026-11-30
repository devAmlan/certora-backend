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
			.enum(["owner", "admin", "member"])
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
