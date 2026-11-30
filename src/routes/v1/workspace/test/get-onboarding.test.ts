import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { OnboardingResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("returns the getting-started steps for a new workspace", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/workspace/onboarding", { headers: { Cookie: cookie } });

	expect(res.status).toBe(200);
	const parsed = OnboardingResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.steps.map((s) => s.id)).toEqual([
		"create_design",
		"create_certificate_template",
		"issue_certificate",
	]);
	expect(parsed.data.percentComplete).toBe(0);
});

test("returns 401 without a session", async () => {
	const res = await app.request("/v1/workspace/onboarding");
	expect(res.status).toBe(401);
});
