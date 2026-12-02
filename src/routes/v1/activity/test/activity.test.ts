import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { cookieFromResponse, deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { MeResponseSchema } from "@/routes/v1/auth/schema";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { addPeople, api, setup, startDraft, waitForJob } from "@/routes/v1/issuances/test/helpers";
import { ActivityActionResponseSchema, PaginatedActivityResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

const PASSWORD = "teammate-password-1";

async function issue(cookie: string, templateId: string, people: [string, string][]) {
	const issuance = await startDraft(cookie, templateId);
	await addPeople(cookie, issuance, people);
	await api(
		cookie,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{},
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);
	await waitForJob(cookie, issuance.id);
}

/** Signs a new teammate with `role` in to the owner's workspace. */
async function teammate(owner: string, role: "admin" | "member") {
	const email = `test-${crypto.randomUUID()}@example.com`;
	created.push(email);
	const added = await api(owner, "POST", "/workspace/members", {
		name: `${role} teammate`,
		email,
		password: PASSWORD,
		role,
	});
	expect(added.status).toBe(201);
	const workspaceId = MeResponseSchema.parse(
		await (await api(owner, "GET", "/auth/me")).json(),
	).activeWorkspaceId;
	const signIn = await app.request("/v1/auth/sign-in", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email, password: PASSWORD }),
	});
	const cookie = cookieFromResponse(signIn);
	await api(cookie, "POST", `/workspaces/${workspaceId}/activate`);
	return cookie;
}

const feed = async (cookie: string) =>
	PaginatedActivityResponseSchema.parse(await (await api(cookie, "GET", "/activity")).json());

test("logs the team's actions and lets owners and admins act on what's still open", async () => {
	const { cookie: owner, email, template } = await setup();
	created.push(email);
	const admin = await teammate(owner, "admin");
	const member = await teammate(owner, "member");
	const other = await getAuthCookie(app);
	created.push(other.email);

	// an admin's certificates wait for the owner's approval
	await issue(admin, template.id, [
		["Ada Lovelace", "ada@example.com"],
		["Alan Turing", "alan@example.com"],
	]);
	const submitted = (await feed(owner)).data[0];
	expect(submitted?.type).toBe("submitted_for_approval");
	expect(submitted?.count).toBe(2);
	expect(submitted?.openCount).toBe(2);
	expect(submitted?.actor?.name).toBe("admin teammate");
	expect(submitted?.certificateTemplateName).toBe(template.name);

	// the owner reviews what's waiting before acting
	const review = PaginatedCertificateResponseSchema.parse(
		await (await api(owner, "GET", `/activity/${submitted?.id}/certificates`)).json(),
	);
	expect(review.pagination.total).toBe(2);
	expect(review.data.map((c) => [c.name, c.status])).toEqual([
		["Ada Lovelace", "pending_approval"],
		["Alan Turing", "pending_approval"],
	]);
	expect((await api(member, "GET", `/activity/${submitted?.id}/certificates`)).status).toBe(403);

	// only owners and admins see the feed; only owners approve; other workspaces get 404
	expect((await api(member, "GET", "/activity")).status).toBe(403);
	expect((await feed(admin)).pagination.total).toBeGreaterThan(0);
	expect((await api(admin, "POST", `/activity/${submitted?.id}/approve`)).status).toBe(403);
	expect((await api(other.cookie, "GET", "/activity")).status).toBe(200);
	expect((await feed(other.cookie)).pagination.total).toBe(0);

	const rejected = ActivityActionResponseSchema.parse(
		await (
			await api(owner, "POST", `/activity/${submitted?.id}/reject`, { reason: "Typo" })
		).json(),
	);
	expect(rejected.updated).toBe(2);
	const after = await feed(owner);
	expect(after.data[0]?.type).toBe("rejected");
	expect(after.data[0]?.reason).toBe("Typo");
	expect(after.data[0]?.openCount).toBe(2);
	expect(after.data.find((a) => a.id === submitted?.id)?.openCount).toBe(0);

	// nothing left to approve on the original; an admin sends the rejected ones back
	const again = await api(owner, "POST", `/activity/${submitted?.id}/approve`);
	expect(ActivityActionResponseSchema.parse(await again.json()).updated).toBe(0);
	const rejection = after.data[0]?.id;
	const resubmitted = await api(admin, "POST", `/activity/${rejection}/resubmit`);
	expect(ActivityActionResponseSchema.parse(await resubmitted.json()).updated).toBe(2);

	const resubmission = (await feed(owner)).data[0];
	expect(resubmission?.type).toBe("resubmitted");
	expect(resubmission?.openCount).toBe(2);
	const approved = await api(owner, "POST", `/activity/${resubmission?.id}/approve`);
	expect(ActivityActionResponseSchema.parse(await approved.json()).ids).toHaveLength(2);
	expect((await feed(owner)).data[0]?.type).toBe("approved");

	// approving a rejection isn't an action on its feed item
	expect((await api(owner, "POST", `/activity/${rejection}/approve`)).status).toBe(400);
	expect((await api(other.cookie, "POST", `/activity/${rejection}/resubmit`)).status).toBe(404);
}, 90_000);
