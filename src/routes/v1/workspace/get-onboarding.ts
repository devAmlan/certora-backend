import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { getOnboardingProgress } from "@/services/workspace-progress-service";
import type { workspaceApi } from "./index";
import { OnboardingResponseSchema } from "./schema";

const getOnboardingRoute = createRoute({
	method: "get",
	tags: ["workspace"],
	summary: "Getting Started progress",
	description: "Onboarding checklist for the active workspace.",
	path: "/onboarding",
	request: {},
	responses: {
		200: {
			description: "Onboarding progress",
			content: { "application/json": { schema: OnboardingResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetWorkspaceOnboarding = (api: typeof workspaceApi) => {
	return api.openapi(getOnboardingRoute, async (c) => {
		return c.json(await getOnboardingProgress(c.get("workspace").id), 200);
	});
};
