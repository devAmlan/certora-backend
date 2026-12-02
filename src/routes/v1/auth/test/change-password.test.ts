import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import {
	cookieFromResponse,
	deleteTestUser,
	getAuthCookie,
	TEST_PASSWORD,
} from "@/libs/utils/cookie-bun-test";

const NEW_PASSWORD = "a-brand-new-password";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

function signIn(email: string, password: string) {
	return app.request("/v1/auth/sign-in", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email, password }),
	});
}

function me(cookie: string) {
	return app.request("/v1/auth/me", { headers: { Cookie: cookie } });
}

test("signs the user out everywhere, including the session that changed it", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const otherDevice = cookieFromResponse(await signIn(email, TEST_PASSWORD));
	expect((await me(otherDevice)).status).toBe(200);

	const res = await app.request("/v1/auth/change-password", {
		method: "POST",
		headers: { Cookie: cookie, "Content-Type": "application/json" },
		body: JSON.stringify({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }),
	});
	expect(res.status).toBe(204);
	// the response clears the session cookie
	expect(res.headers.getSetCookie().some((c) => /max-age=0/i.test(c))).toBe(true);

	expect((await me(cookie)).status).toBe(401);
	expect((await me(otherDevice)).status).toBe(401);
	expect((await signIn(email, TEST_PASSWORD)).status).toBe(401);
	expect((await signIn(email, NEW_PASSWORD)).status).toBe(200);
});

test("a wrong current password changes nothing and keeps the session", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/auth/change-password", {
		method: "POST",
		headers: { Cookie: cookie, "Content-Type": "application/json" },
		body: JSON.stringify({ currentPassword: "not-my-password", newPassword: NEW_PASSWORD }),
	});
	expect(res.status).toBe(400);
	expect((await me(cookie)).status).toBe(200);
});
