import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createDesign } from "@/routes/v1/designs/test/helpers";
import { PaginatedCertificateTemplateResponseSchema } from "../schema";
import { createTemplate, templateRequest } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

async function list(cookie: string, query = "") {
	const res = await templateRequest(cookie, "GET", query);
	expect(res.status).toBe(200);
	return {
		body: PaginatedCertificateTemplateResponseSchema.parse(await res.json()),
		cacheStatus: res.headers.get("X-Cache-Status"),
	};
}

test("lists newest first with designs, paging and a stable total", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie, { name: "Frame" });
	const first = await createTemplate(cookie, { name: "First", designIds: [design.id] });
	const second = await createTemplate(cookie, { name: "Second", designIds: [design.id] });

	const { body } = await list(cookie);
	expect(body.data.map((t) => t.id)).toEqual([second.id, first.id]);
	expect(body.data[0]?.designs.map((d) => d.name)).toEqual(["Frame"]);
	expect(body.pagination.total).toBe(2);

	const page2 = await list(cookie, "?limit=1&offset=1");
	expect(page2.body.data.map((t) => t.id)).toEqual([first.id]);
	expect(page2.body.pagination.total).toBe(2);
});

test("searches by name and filters by design", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const a = await createDesign(cookie, { name: "A" });
	const b = await createDesign(cookie, { name: "B" });
	await createTemplate(cookie, { name: "AI Notes", designIds: [a.id] });
	await createTemplate(cookie, { name: "Python 101", designIds: [b.id] });
	await createTemplate(cookie, { name: "Both", designIds: [a.id, b.id] });

	const names = async (query: string) =>
		(await list(cookie, query)).body.data.map((t) => t.name).sort();
	expect(await names("?search=notes")).toEqual(["AI Notes"]);
	expect(await names(`?designId=${a.id}`)).toEqual(["AI Notes", "Both"]);
	expect(await names(`?designIdNot=${a.id}`)).toEqual(["Python 101"]);
	expect(await names(`?designId=${a.id},${b.id}&sort=name`)).toEqual([
		"AI Notes",
		"Both",
		"Python 101",
	]);
	expect(await names("?createdAtTo=2000-01-01")).toEqual([]);
});

test("caches lists and invalidates them on change", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	await createTemplate(cookie, { name: "One", designIds: [design.id] });

	expect((await list(cookie)).cacheStatus).toBe("MISS");
	expect((await list(cookie)).cacheStatus).toBe("HIT");
	await createTemplate(cookie, { name: "Two", designIds: [design.id] });
	const after = await list(cookie);
	expect(after.cacheStatus).toBe("MISS");
	expect(after.body.pagination.total).toBe(2);
});

test("only lists the caller's workspace and validates the query", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);
	await createTemplate(a.cookie, { name: "Mine", designIds: [design.id] });

	expect((await list(b.cookie)).body.pagination.total).toBe(0);
	expect((await templateRequest(a.cookie, "GET", "?designId=nope")).status).toBe(400);
	expect((await templateRequest(a.cookie, "GET", "?sort=updatedAt")).status).toBe(400);
});
