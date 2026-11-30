import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import {
	cookieFromResponse,
	deleteTestUser,
	getAuthCookie,
	TEST_PASSWORD,
} from "@/libs/utils/cookie-bun-test";
import { SignInResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

function signIn(body: unknown) {
	return app.request("/v1/auth/sign-in", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

test("signs in with valid credentials and returns workspaces", async () => {
	const { email } = await getAuthCookie(app);
	created.push(email);

	const res = await signIn({ email, password: TEST_PASSWORD });

	expect(res.status).toBe(200);
	const parsed = SignInResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.workspaces).toHaveLength(1);
	expect(cookieFromResponse(res)).toContain("session_token");
});

test("wrong password and unknown email return the same 401", async () => {
	const { email } = await getAuthCookie(app);
	created.push(email);

	const wrongPassword = await signIn({ email, password: "not-the-password" });
	const unknownEmail = await signIn({ email: `nobody-${email}`, password: TEST_PASSWORD });

	expect(wrongPassword.status).toBe(401);
	expect(unknownEmail.status).toBe(401);
	const a = await wrongPassword.json();
	const b = await unknownEmail.json();
	expect(ErrorSchema.safeParse(a).success).toBe(true);
	expect(a.message).toBe(b.message);
});
