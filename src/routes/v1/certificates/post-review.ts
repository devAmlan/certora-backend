import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { publishWorkspaceEvent } from "@/libs/events";
import { requirePermission } from "@/middlewares/rbac";
import { reviewMany } from "@/repositories/certificate";
import { invalidateCertificateCache } from "./cache";
import type { certificatesApi } from "./index";
import { RejectCertificatesSchema, ReviewCertificatesSchema, ReviewResponseSchema } from "./schema";

const responses = {
	200: {
		description: "How many certificates changed",
		content: { "application/json": { schema: ReviewResponseSchema } },
	},
	...openApiErrorResponses,
};

const approveRoute = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Approve certificates",
	description:
		"Issues certificates waiting for approval (pending_approval → issued). Owners only. Others are skipped.",
	path: "/bulk-approve",
	middleware: [requirePermission("certificate", "approve")] as const,
	request: {
		body: {
			description: "Certificates to approve",
			required: true,
			content: { "application/json": { schema: ReviewCertificatesSchema } },
		},
	},
	responses,
});

const rejectRoute = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Reject certificates",
	description:
		"Turns down certificates waiting for approval (pending_approval → rejected), with an optional reason. Owners only.",
	path: "/bulk-reject",
	middleware: [requirePermission("certificate", "approve")] as const,
	request: {
		body: {
			description: "Certificates to reject",
			required: true,
			content: { "application/json": { schema: RejectCertificatesSchema } },
		},
	},
	responses,
});

const submitRoute = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Send certificates for approval",
	description: "Sends rejected certificates back to the owner (rejected → pending_approval).",
	path: "/bulk-submit",
	middleware: [requirePermission("certificate", "submit")] as const,
	request: {
		body: {
			description: "Certificates to send for approval",
			required: true,
			content: { "application/json": { schema: ReviewCertificatesSchema } },
		},
	},
	responses,
});

/** Drops cached lists and tells the workspace's open apps, when anything changed. */
async function announce(
	workspaceId: string,
	reason: "approved" | "rejected" | "resubmitted",
	count: number,
	actorId: string,
): Promise<void> {
	if (count === 0) return;
	await invalidateCertificateCache();
	await publishWorkspaceEvent(workspaceId, {
		type: "certificates.changed",
		reason,
		count,
		actorId,
	});
}

export const registerPostReviewCertificates = (api: typeof certificatesApi) => {
	api.openapi(approveRoute, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		const changed = await reviewMany(ids, c.get("workspace").id, "approve", {
			userId: c.get("user").id,
		});
		await announce(c.get("workspace").id, "approved", changed.length, c.get("user").id);
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	api.openapi(rejectRoute, async (c) => {
		const body = c.req.valid("json");
		const ids = [...new Set(body.ids)];
		const changed = await reviewMany(ids, c.get("workspace").id, "reject", {
			userId: c.get("user").id,
			reason: body.reason || null,
		});
		await announce(c.get("workspace").id, "rejected", changed.length, c.get("user").id);
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	api.openapi(submitRoute, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		const changed = await reviewMany(ids, c.get("workspace").id, "submit", {
			userId: c.get("user").id,
		});
		await announce(c.get("workspace").id, "resubmitted", changed.length, c.get("user").id);
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	return api;
};
