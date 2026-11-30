import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { WorkspaceListResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("lists the caller's workspaces", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await app.request("/v1/workspaces", { headers: { Cookie: cookie } });

	expect(res.status).toBe(200);
	const parsed = WorkspaceListResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.data).toHaveLength(1);
	expect(parsed.data.data[0]?.role).toBe("owner");
});

test("does not include other users' workspaces", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);

	const listA = WorkspaceListResponseSchema.parse(
		await (await app.request("/v1/workspaces", { headers: { Cookie: a.cookie } })).json(),
	);
	const listB = WorkspaceListResponseSchema.parse(
		await (await app.request("/v1/workspaces", { headers: { Cookie: b.cookie } })).json(),
	);

	const idsB = new Set(listB.data.map((w) => w.id));
	expect(listA.data.some((w) => idsB.has(w.id))).toBe(false);
});

test("returns 401 without a session", async () => {
	const res = await app.request("/v1/workspaces");

	expect(res.status).toBe(401);
	expect(ErrorSchema.safeParse(await res.json()).success).toBe(true);
});
