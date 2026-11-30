import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { MeResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("returns the user, workspaces and active workspace", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/auth/me", { headers: { Cookie: cookie } });

	expect(res.status).toBe(200);
	const parsed = MeResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.user.email).toBe(email);
	expect(parsed.data.workspaces.map((w) => w.id)).toContain(parsed.data.activeWorkspaceId);
});

test("returns 401 without a session", async () => {
	const res = await app.request("/v1/auth/me");

	expect(res.status).toBe(401);
	const body = await res.json();
	expect(ErrorSchema.safeParse(body).success).toBe(true);
	expect(body.code).toBe("UNAUTHORIZED");
});
