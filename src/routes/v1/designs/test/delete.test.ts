import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createDesign, joinWorkspace, request } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("owner archives a design; it disappears from get and list", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	await request(cookie, "GET", ""); // warm the list cache

	const res = await request(cookie, "DELETE", `/${design.id}`);

	expect(res.status).toBe(204);
	expect((await request(cookie, "GET", `/${design.id}`)).status).toBe(404);
	expect((await (await request(cookie, "GET", "")).json()).pagination.total).toBe(0);
	expect((await request(cookie, "DELETE", `/${design.id}`)).status).toBe(404);
});

test("an admin can delete", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const admin = await joinWorkspace(owner.cookie, "admin");
	created.push(admin.email);
	const design = await createDesign(owner.cookie);

	expect((await request(admin.cookie, "DELETE", `/${design.id}`)).status).toBe(204);
});

test("returns 403 for a plain member", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(member.email);
	const design = await createDesign(owner.cookie);

	const res = await request(member.cookie, "DELETE", `/${design.id}`);

	expect(res.status).toBe(403);
	expect((await res.json()).code).toBe("FORBIDDEN");
	expect((await request(owner.cookie, "GET", `/${design.id}`)).status).toBe(200);
});

test("returns 404 for a design in another workspace", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);

	expect((await request(b.cookie, "DELETE", `/${design.id}`)).status).toBe(404);
	expect((await request(a.cookie, "GET", `/${design.id}`)).status).toBe(200);
});
