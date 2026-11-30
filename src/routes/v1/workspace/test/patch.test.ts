import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { addMember } from "@/repositories/workspace";
import { MeResponseSchema } from "@/routes/v1/auth/schema";
import { WorkspaceResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

function patch(cookie: string, body: unknown) {
	return app.request("/v1/workspace", {
		method: "PATCH",
		headers: { Cookie: cookie, "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

async function getMe(cookie: string) {
	const res = await app.request("/v1/auth/me", { headers: { Cookie: cookie } });
	return MeResponseSchema.parse(await res.json());
}

test("owner updates name and support email", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await patch(cookie, { name: "  Acme Academy ", supportEmail: "Help@Acme.Example" });

	expect(res.status).toBe(200);
	const parsed = WorkspaceResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.name).toBe("Acme Academy");
	expect(parsed.data.supportEmail).toBe("help@acme.example");
	expect(parsed.data.role).toBe("owner");
});

test("only provided fields change and supportEmail can be cleared", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	await patch(cookie, { name: "Acme", supportEmail: "help@acme.example" });

	const res = await patch(cookie, { supportEmail: null });

	expect(res.status).toBe(200);
	const body = WorkspaceResponseSchema.parse(await res.json());
	expect(body.name).toBe("Acme");
	expect(body.supportEmail).toBeNull();
});

test("returns 400 for invalid fields", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await patch(cookie, { name: "", supportEmail: "not-an-email" });

	expect(res.status).toBe(400);
	const body = await res.json();
	expect(ErrorSchema.safeParse(body).success).toBe(true);
	expect(body.code).toBe("BAD_REQUEST");
});

test("returns 403 for a plain member", async () => {
	const owner = await getAuthCookie(app);
	const member = await getAuthCookie(app);
	created.push(owner.email, member.email);
	const workspaceId = (await getMe(owner.cookie)).activeWorkspaceId;
	await addMember({ workspaceId, userId: (await getMe(member.cookie)).user.id, role: "member" });
	await app.request(`/v1/workspaces/${workspaceId}/activate`, {
		method: "POST",
		headers: { Cookie: member.cookie },
	});

	const res = await patch(member.cookie, { name: "Hijacked" });

	expect(res.status).toBe(403);
	expect((await res.json()).code).toBe("FORBIDDEN");
});
