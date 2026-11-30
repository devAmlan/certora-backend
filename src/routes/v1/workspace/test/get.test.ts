import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { MeResponseSchema } from "@/routes/v1/auth/schema";
import { WorkspaceResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("returns the active workspace", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const me = MeResponseSchema.parse(
		await (await app.request("/v1/auth/me", { headers: { Cookie: cookie } })).json(),
	);

	const res = await app.request("/v1/workspace", { headers: { Cookie: cookie } });

	expect(res.status).toBe(200);
	const parsed = WorkspaceResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.id).toBe(me.activeWorkspaceId);
	expect(parsed.data.role).toBe("owner");
	expect(parsed.data.name).toBe("Test User's work");
});

test("returns 401 without a session", async () => {
	const res = await app.request("/v1/workspace");

	expect(res.status).toBe(401);
	expect(ErrorSchema.safeParse(await res.json()).success).toBe(true);
});
