import { PLAN_CERTIFICATE_LIMITS } from "@/constants/plans";
import { countIssuedSince as countCertificatesIssuedSince } from "@/repositories/certificate";
import { countForWorkspace as countCertificateTemplates } from "@/repositories/certificate-template";
import { countForWorkspace as countDesigns } from "@/repositories/design";
import type { WorkspacePlan } from "@/repositories/workspace";

export type WorkspaceUsage = {
	certificates: { used: number; limit: number | null; period: "year"; resetsAt: string };
	plan: WorkspacePlan;
};

export type OnboardingStepId =
	| "create_design"
	| "create_certificate_template"
	| "issue_certificate";

export type OnboardingProgress = {
	percentComplete: number;
	steps: { id: OnboardingStepId; label: string; isDone: boolean }[];
};

/** Start of the current usage period: Jan 1 of this year (UTC). */
export function usagePeriodStart(now = new Date()): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
}

const ONBOARDING_STEPS: {
	id: OnboardingStepId;
	label: string;
	isDone: (workspaceId: string) => Promise<boolean>;
}[] = [
	{
		id: "create_design",
		label: "Create a design",
		isDone: async (workspaceId) => (await countDesigns(workspaceId)) > 0,
	},
	{
		id: "create_certificate_template",
		label: "Create a certificate template",
		isDone: async (workspaceId) => (await countCertificateTemplates(workspaceId)) > 0,
	},
	{
		id: "issue_certificate",
		label: "Issue your first certificate",
		isDone: async (workspaceId) =>
			(await countCertificatesIssuedSince(workspaceId, new Date(0))) > 0,
	},
];

/** Certificate usage for the current calendar year (UTC) against the plan's limit. */
export async function getWorkspaceUsage(workspace: {
	id: string;
	plan: WorkspacePlan;
}): Promise<WorkspaceUsage> {
	const year = new Date().getUTCFullYear();
	const periodStart = new Date(Date.UTC(year, 0, 1));
	const resetsAt = new Date(Date.UTC(year + 1, 0, 1));

	return {
		certificates: {
			used: await countCertificatesIssuedSince(workspace.id, periodStart),
			limit: PLAN_CERTIFICATE_LIMITS[workspace.plan],
			period: "year",
			resetsAt: resetsAt.toISOString(),
		},
		plan: workspace.plan,
	};
}

/** "Getting Started" checklist for a workspace. */
export async function getOnboardingProgress(workspaceId: string): Promise<OnboardingProgress> {
	const steps = await Promise.all(
		ONBOARDING_STEPS.map(async ({ id, label, isDone }) => ({
			id,
			label,
			isDone: await isDone(workspaceId),
		})),
	);
	const done = steps.filter((step) => step.isDone).length;
	return { percentComplete: Math.round((done / steps.length) * 100), steps };
}
