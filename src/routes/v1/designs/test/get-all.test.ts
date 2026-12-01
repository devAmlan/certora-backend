import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { PaginatedDesignResponseSchema } from "../schema";
import { createDesign, joinWorkspace, request } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

async function list(cookie: string, query = "") {
	const res = await request(cookie, "GET", query);
	expect(res.status).toBe(200);
	const parsed = PaginatedDesignResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) throw parsed.error;
	return { body: parsed.data, cacheStatus: res.headers.get("X-Cache-Status") };
}

test("lists designs newest first without documents, with pagination", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const first = await createDesign(cookie, { name: "Alpha" });
	const second = await createDesign(cookie, { name: "Beta" });

	const { body } = await list(cookie);

	expect(body.pagination).toEqual({ limit: 100, offset: 0, total: 2 });
	expect(body.data.map((d) => d.id)).toEqual([second.id, first.id]);
	expect("document" in (body.data[0] ?? {})).toBe(false);
	expect(body.data[0]?.page).toEqual({ size: "a4", orientation: "landscape" });

	const page = await list(cookie, "?limit=1&offset=1");
	expect(page.body.data.map((d) => d.id)).toEqual([first.id]);
	expect(page.body.pagination.total).toBe(2);
});

test("filters by search, kind and sorts by name", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	await createDesign(cookie, { name: "zeta badge", kind: "badge" });
	await createDesign(cookie, { name: "Alpha certificate", kind: "certificate" });
	await createDesign(cookie, { name: "100%_letter", kind: "letter" });

	expect((await list(cookie, "?search=CERT")).body.data.map((d) => d.name)).toEqual([
		"Alpha certificate",
	]);
	expect((await list(cookie, "?search=%25_")).body.data.map((d) => d.name)).toEqual([
		"100%_letter",
	]);
	expect((await list(cookie, "?kind=badge,letter&sort=name")).body.data.map((d) => d.kind)).toEqual(
		["letter", "badge"],
	);
	expect((await list(cookie, "?kindNot=badge")).body.pagination.total).toBe(2);
	expect((await list(cookie, "?usedInTemplate=true")).body.pagination.total).toBe(0);
	expect((await list(cookie, "?createdAtTo=2000-01-01")).body.pagination.total).toBe(0);
});

test("returns 400 for invalid query params", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	expect((await request(cookie, "GET", "?limit=0")).status).toBe(400);
	expect((await request(cookie, "GET", "?kind=poster")).status).toBe(400);
	expect((await request(cookie, "GET", "?sort=updatedAt")).status).toBe(400);
});

test("serves a cached list and invalidates it on create", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	await createDesign(cookie);

	expect((await list(cookie)).cacheStatus).toBe("MISS");
	const hit = await list(cookie);
	expect(hit.cacheStatus).toBe("HIT");
	expect(hit.body.pagination.total).toBe(1);

	await createDesign(cookie);
	const afterCreate = await list(cookie);
	expect(afterCreate.cacheStatus).toBe("MISS");
	expect(afterCreate.body.pagination.total).toBe(2);
});

test("hides other workspaces' designs and other members' private designs", async () => {
	const owner = await getAuthCookie(app);
	const stranger = await getAuthCookie(app);
	created.push(owner.email, stranger.email);
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(member.email);
	await createDesign(owner.cookie, { name: "Shared" });
	const secret = await createDesign(owner.cookie, { name: "Secret" });
	await request(owner.cookie, "PATCH", `/${secret.id}`, { isPrivate: true });
	await createDesign(stranger.cookie, { name: "Elsewhere" });

	expect((await list(owner.cookie)).body.data.map((d) => d.name).sort()).toEqual([
		"Secret",
		"Shared",
	]);
	expect((await list(member.cookie)).body.data.map((d) => d.name)).toEqual(["Shared"]);
	expect((await list(stranger.cookie)).body.data.map((d) => d.name)).toEqual(["Elsewhere"]);
});

test("owners and admins see members' private designs; other members do not", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const admin = await joinWorkspace(owner.cookie, "admin");
	const author = await joinWorkspace(owner.cookie, "member");
	const otherMember = await joinWorkspace(owner.cookie, "member");
	created.push(admin.email, author.email, otherMember.email);
	const draft = await createDesign(author.cookie, { name: "Draft" });
	await request(author.cookie, "PATCH", `/${draft.id}`, { isPrivate: true });

	for (const viewer of [owner, admin, author]) {
		const names = (await list(viewer.cookie)).body.data.map((d) => d.name);
		expect(names).toContain("Draft");
		expect((await request(viewer.cookie, "GET", `/${draft.id}`)).status).toBe(200);
	}
	expect((await list(otherMember.cookie)).body.data.map((d) => d.name)).not.toContain("Draft");
	expect((await request(otherMember.cookie, "GET", `/${draft.id}`)).status).toBe(404);

	// an admin can also tidy it up
	expect((await request(admin.cookie, "DELETE", `/${draft.id}`)).status).toBe(204);
});
