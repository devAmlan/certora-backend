import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById, findCoveredIds, openStatus } from "@/repositories/activity";
import type { CertificateStatus, ReviewAction } from "@/repositories/certificate";
import { reviewCertificates } from "@/services/certificate-review-service";
import type { activityApi } from "./index";
import {
	ActivityActionResponseSchema,
	ActivityIdParamSchema,
	RejectActivitySchema,
} from "./schema";

const responses = {
	200: {
		description: "How many certificates changed, and which",
		content: { "application/json": { schema: ActivityActionResponseSchema } },
	},
	...openApiErrorResponses,
};

const approveRoute = createRoute({
	method: "post",
	tags: ["activity"],
	summary: "Approve an activity's certificates",
	description:
		"Approves (issues) the certificates of this activity that are still waiting for approval. Owners only.",
	path: "/{id}/approve",
	middleware: [
		requirePermission("activity", "view"),
		requirePermission("certificate", "approve"),
	] as const,
	request: { params: ActivityIdParamSchema },
	responses,
});

const rejectRoute = createRoute({
	method: "post",
	tags: ["activity"],
	summary: "Reject an activity's certificates",
	description:
		"Rejects the certificates of this activity that are still waiting for approval, with an optional reason. Owners only.",
	path: "/{id}/reject",
	middleware: [
		requirePermission("activity", "view"),
		requirePermission("certificate", "approve"),
	] as const,
	request: {
		params: ActivityIdParamSchema,
		body: {
			description: "Why they're rejected",
			required: false,
			content: { "application/json": { schema: RejectActivitySchema } },
		},
	},
	responses,
});

const resubmitRoute = createRoute({
	method: "post",
	tags: ["activity"],
	summary: "Send a rejection's certificates for approval again",
	description:
		"Sends the certificates of this rejection that are still rejected back for approval. Owners and admins.",
	path: "/{id}/resubmit",
	middleware: [
		requirePermission("activity", "view"),
		requirePermission("certificate", "submit"),
	] as const,
	request: { params: ActivityIdParamSchema },
	responses,
});

/** Applies `action` to the activity's certificates that are still in `status`. */
async function act(
	activityId: string,
	workspaceId: string,
	userId: string,
	action: ReviewAction,
	status: CertificateStatus,
	reason?: string,
): Promise<{ updated: number; ids: string[] }> {
	const activity = await findById(activityId, workspaceId);
	if (!activity) {
		throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Activity not found" });
	}
	if (openStatus(activity.type) !== status) {
		throw new OpenStatusApiError({
			code: "BAD_REQUEST",
			message: `Can't ${action} the certificates of this activity`,
		});
	}
	const ids = await findCoveredIds(activity, status);
	const changed = await reviewCertificates(workspaceId, ids, action, {
		userId,
		reason: reason || null,
	});
	return { updated: changed.length, ids: changed };
}

export const registerPostActivityActions = (api: typeof activityApi) => {
	api.openapi(approveRoute, async (c) => {
		const result = await act(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.get("user").id,
			"approve",
			"pending_approval",
		);
		return c.json(result, 200);
	});
	api.openapi(rejectRoute, async (c) => {
		const result = await act(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.get("user").id,
			"reject",
			"pending_approval",
			c.req.valid("json").reason,
		);
		return c.json(result, 200);
	});
	api.openapi(resubmitRoute, async (c) => {
		const result = await act(
			c.req.valid("param").id,
			c.get("workspace").id,
			c.get("user").id,
			"submit",
			"rejected",
		);
		return c.json(result, 200);
	});
	return api;
};
