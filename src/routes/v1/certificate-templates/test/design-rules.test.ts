import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { PaginatedDesignResponseSchema } from "@/routes/v1/designs/schema";
import { createDesign, request } from "@/routes/v1/designs/test/helpers";
import { createTemplate } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("a design used by a template can't be deleted or made private", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	await createTemplate(cookie, { name: "Uses it", designIds: [design.id] });

	const del = await request(cookie, "DELETE", `/${design.id}`);
	expect(del.status).toBe(409);
	expect((await del.json()).message).toContain("Uses it");

	const priv = await request(cookie, "PATCH", `/${design.id}`, { isPrivate: true });
	expect(priv.status).toBe(409);

	// other edits are fine
	expect((await request(cookie, "PATCH", `/${design.id}`, { name: "Renamed" })).status).toBe(200);
});

test("the designs list reports usage and filters by it", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const used = await createDesign(cookie, { name: "Used" });
	await createDesign(cookie, { name: "Unused" });
	await createTemplate(cookie, { name: "T1", designIds: [used.id] });
	await createTemplate(cookie, { name: "T2", designIds: [used.id] });

	const get = async (query: string) =>
		PaginatedDesignResponseSchema.parse(await (await request(cookie, "GET", query)).json()).data;

	const all = await get("");
	expect(all.find((d) => d.name === "Used")?.usedInTemplateCount).toBe(2);
	expect(all.find((d) => d.name === "Unused")?.usedInTemplateCount).toBe(0);
	expect((await get("?usedInTemplate=true")).map((d) => d.name)).toEqual(["Used"]);
	expect((await get("?usedInTemplate=false")).map((d) => d.name)).toEqual(["Unused"]);
});
