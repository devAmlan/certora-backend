import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { DesignResponseSchema } from "../schema";
import { createDesign, joinWorkspace, request } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("duplicates with a default name when no body is sent", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie, { name: "Original", kind: "badge" });

	const res = await request(cookie, "POST", `/${design.id}/duplicate`);

	expect(res.status).toBe(201);
	const parsed = DesignResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.id).not.toBe(design.id);
	expect(parsed.data.name).toBe("Copy of Original");
	expect(parsed.data.kind).toBe("badge");
	expect(parsed.data.document).toEqual(design.document);
});

test("uses the provided name", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);

	const res = await request(cookie, "POST", `/${design.id}/duplicate`, { name: "Second version" });

	expect(res.status).toBe(201);
	expect(DesignResponseSchema.parse(await res.json()).name).toBe("Second version");
});

test("the copy of a shared design belongs to whoever duplicated it", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const member = await joinWorkspace(owner.cookie, "member");
	const otherMember = await joinWorkspace(owner.cookie, "member");
	created.push(member.email, otherMember.email);
	const design = await createDesign(owner.cookie);

	const res = await request(member.cookie, "POST", `/${design.id}/duplicate`);
	expect(res.status).toBe(201);
	const copy = DesignResponseSchema.parse(await res.json());

	// Once private, the copy is visible to its creator but not to another member,
	// proving the member who duplicated it owns it.
	await request(member.cookie, "PATCH", `/${copy.id}`, { isPrivate: true });
	expect((await request(member.cookie, "GET", `/${copy.id}`)).status).toBe(200);
	expect((await request(otherMember.cookie, "GET", `/${copy.id}`)).status).toBe(404);
});

test("returns 404 for a design in another workspace", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);

	expect((await request(b.cookie, "POST", `/${design.id}/duplicate`)).status).toBe(404);
});
