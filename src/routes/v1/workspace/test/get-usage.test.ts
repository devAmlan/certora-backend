import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { WorkspaceUsageResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("returns usage for a new free workspace", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/workspace/usage", { headers: { Cookie: cookie } });

	expect(res.status).toBe(200);
	const parsed = WorkspaceUsageResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.plan).toBe("free");
	expect(parsed.data.certificates.used).toBe(0);
	expect(parsed.data.certificates.limit).toBe(250);
	const nextYear = new Date().getUTCFullYear() + 1;
	expect(parsed.data.certificates.resetsAt).toBe(`${nextYear}-01-01T00:00:00.000Z`);
});

test("returns 401 without a session", async () => {
	const res = await app.request("/v1/workspace/usage");
	expect(res.status).toBe(401);
});
