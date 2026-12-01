import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { DesignResponseSchema } from "../schema";
import { createDesign, joinWorkspace, request, sampleDocument } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("updates only the provided fields", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie, { name: "Before" });

	const res = await request(cookie, "PATCH", `/${design.id}`, { name: "After", isPrivate: true });

	expect(res.status).toBe(200);
	const parsed = DesignResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.name).toBe("After");
	expect(parsed.data.isPrivate).toBe(true);
	expect(parsed.data.kind).toBe("certificate");
	expect(parsed.data.document.elements).toHaveLength(sampleDocument.elements.length);
	expect(Date.parse(parsed.data.updatedAt)).toBeGreaterThanOrEqual(Date.parse(design.updatedAt));
});

test("replaces the document", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);

	const res = await request(cookie, "PATCH", `/${design.id}`, {
		document: {
			...sampleDocument,
			page: { size: "letter", orientation: "portrait" },
			elements: [],
		},
	});

	expect(res.status).toBe(200);
	const body = DesignResponseSchema.parse(await res.json());
	expect(body.document.page).toEqual({ size: "letter", orientation: "portrait" });
	expect(body.document.elements).toEqual([]);
});

test("a plain member can edit a shared design", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(member.email);
	const design = await createDesign(owner.cookie);

	expect((await request(member.cookie, "PATCH", `/${design.id}`, { name: "Edited" })).status).toBe(
		200,
	);
});

test("returns 400 for an empty body", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);

	expect((await request(cookie, "PATCH", `/${design.id}`, {})).status).toBe(400);
});

test("returns 404 for a design in another workspace", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);

	const res = await request(b.cookie, "PATCH", `/${design.id}`, { name: "Hijacked" });

	expect(res.status).toBe(404);
});
