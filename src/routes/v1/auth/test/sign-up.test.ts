import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import {
	cookieFromResponse,
	deleteTestUser,
	TEST_PASSWORD,
	uniqueTestEmail,
} from "@/libs/utils/cookie-bun-test";
import { SignUpResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

function signUp(body: unknown) {
	return app.request("/v1/auth/sign-up", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

test("creates a user and their owner workspace, and sets a session cookie", async () => {
	const email = uniqueTestEmail();
	created.push(email);

	const res = await signUp({ name: "Amlan", email: email.toUpperCase(), password: TEST_PASSWORD });

	expect(res.status).toBe(201);
	const parsed = SignUpResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.user.email).toBe(email);
	expect(parsed.data.workspace.role).toBe("owner");
	expect(parsed.data.workspace.name).toBe("Amlan's work");
	expect(cookieFromResponse(res)).toContain("session_token");
});

test("rejects an email that is already registered with 409", async () => {
	const email = uniqueTestEmail();
	created.push(email);
	await signUp({ name: "First", email, password: TEST_PASSWORD });

	const res = await signUp({ name: "Second", email, password: TEST_PASSWORD });

	expect(res.status).toBe(409);
	expect(ErrorSchema.safeParse(await res.json()).success).toBe(true);
});

test("rejects a short password with 400", async () => {
	const res = await signUp({ name: "Amlan", email: uniqueTestEmail(), password: "short" });

	expect(res.status).toBe(400);
	const body = await res.json();
	expect(ErrorSchema.safeParse(body).success).toBe(true);
	expect(body.code).toBe("BAD_REQUEST");
});
