import { afterEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { addMember } from "@/repositories/workspace";
import { MeResponseSchema } from "@/routes/v1/auth/schema";
import { WorkspaceResponseSchema } from "@/routes/v1/workspace/schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

async function getMe(cookie: string) {
	const res = await app.request("/v1/auth/me", { headers: { Cookie: cookie } });
	return MeResponseSchema.parse(await res.json());
}

test("switches the session to a workspace the user is a member of", async () => {
	const owner = await getAuthCookie(app);
	const member = await getAuthCookie(app);
	created.push(owner.email, member.email);

	const ownerMe = await getMe(owner.cookie);
	const memberMe = await getMe(member.cookie);
	const target = ownerMe.activeWorkspaceId;
	await addMember({ workspaceId: target, userId: memberMe.user.id, role: "member" });

	const res = await app.request(`/v1/workspaces/${target}/activate`, {
		method: "POST",
		headers: { Cookie: member.cookie },
	});

	expect(res.status).toBe(200);
	const parsed = WorkspaceResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.id).toBe(target);
	expect(parsed.data.role).toBe("member");

	const active = await app.request("/v1/workspace", { headers: { Cookie: member.cookie } });
	expect(WorkspaceResponseSchema.parse(await active.json()).id).toBe(target);
});

test("returns 403 for a workspace the user is not a member of", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const otherWorkspace = (await getMe(a.cookie)).activeWorkspaceId;

	const res = await app.request(`/v1/workspaces/${otherWorkspace}/activate`, {
		method: "POST",
		headers: { Cookie: b.cookie },
	});

	expect(res.status).toBe(403);
	const body = await res.json();
	expect(ErrorSchema.safeParse(body).success).toBe(true);
	expect(body.code).toBe("FORBIDDEN");
});

test("returns 404 for an unknown workspace", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request(`/v1/workspaces/${randomUUID()}/activate`, {
		method: "POST",
		headers: { Cookie: cookie },
	});

	expect(res.status).toBe(404);
	expect((await res.json()).code).toBe("NOT_FOUND");
});

test("returns 400 for a malformed id", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/workspaces/not-a-uuid/activate", {
		method: "POST",
		headers: { Cookie: cookie },
	});

	expect(res.status).toBe(400);
	expect((await res.json()).code).toBe("BAD_REQUEST");
});
