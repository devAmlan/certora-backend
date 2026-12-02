import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { reviewCertificates } from "@/services/certificate-review-service";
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
		"Issues certificates waiting for approval, or rejected earlier (pending_approval | rejected → issued). A certificate issued before keeps its issue date. Owners only. Others are skipped.",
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
		"Turns down certificates waiting for approval, or already issued (pending_approval | issued → rejected), with an optional reason. Rejecting an issued certificate takes its verification page offline. Owners only.",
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

const unapproveRoute = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Undo approving certificates",
	description:
		"Moves issued certificates back to waiting for approval (issued → pending_approval) and takes their verification pages offline. Used to undo an approval. Owners only.",
	path: "/bulk-unapprove",
	middleware: [requirePermission("certificate", "approve")] as const,
	request: {
		body: {
			description: "Certificates to move back to waiting for approval",
			required: true,
			content: { "application/json": { schema: ReviewCertificatesSchema } },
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

export const registerPostReviewCertificates = (api: typeof certificatesApi) => {
	api.openapi(approveRoute, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		const changed = await reviewCertificates(c.get("workspace").id, ids, "approve", {
			userId: c.get("user").id,
		});
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	api.openapi(rejectRoute, async (c) => {
		const body = c.req.valid("json");
		const ids = [...new Set(body.ids)];
		const changed = await reviewCertificates(c.get("workspace").id, ids, "reject", {
			userId: c.get("user").id,
			reason: body.reason || null,
		});
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	api.openapi(unapproveRoute, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		const changed = await reviewCertificates(c.get("workspace").id, ids, "unapprove", {
			userId: c.get("user").id,
		});
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	api.openapi(submitRoute, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		const changed = await reviewCertificates(c.get("workspace").id, ids, "submit", {
			userId: c.get("user").id,
		});
		return c.json({ updated: changed.length, skipped: ids.length - changed.length }, 200);
	});
	return api;
};
