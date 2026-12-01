import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { DesignResponseSchema } from "../schema";
import { createDesign, joinWorkspace, request, sampleDocument } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("returns the design with its document", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);

	const res = await request(cookie, "GET", `/${design.id}`);

	expect(res.status).toBe(200);
	const parsed = DesignResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.id).toBe(design.id);
	expect(parsed.data.document.elements.map((e) => e.id)).toEqual(
		sampleDocument.elements.map((e) => e.id),
	);
});

test("returns 404 for a design in another workspace", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);

	const res = await request(b.cookie, "GET", `/${design.id}`);

	expect(res.status).toBe(404);
	expect((await res.json()).code).toBe("NOT_FOUND");
});

test("returns 404 for another member's private design", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(member.email);
	const design = await createDesign(owner.cookie);
	await request(owner.cookie, "PATCH", `/${design.id}`, { isPrivate: true });

	expect((await request(member.cookie, "GET", `/${design.id}`)).status).toBe(404);
	expect((await request(owner.cookie, "GET", `/${design.id}`)).status).toBe(200);
});

test("returns 400 for a non-UUID id", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	expect((await request(cookie, "GET", "/not-a-uuid")).status).toBe(400);
});
