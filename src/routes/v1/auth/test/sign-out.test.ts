import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("ends the session so /me returns 401 afterwards", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/auth/sign-out", {
		method: "POST",
		headers: { Cookie: cookie },
	});
	expect(res.status).toBe(204);

	const me = await app.request("/v1/auth/me", { headers: { Cookie: cookie } });
	expect(me.status).toBe(401);
});

test("succeeds when not signed in", async () => {
	const res = await app.request("/v1/auth/sign-out", { method: "POST" });
	expect(res.status).toBe(204);
});
