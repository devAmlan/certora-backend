import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createDesign, request } from "@/routes/v1/designs/test/helpers";
import { CertificateTemplateResponseSchema } from "../schema";
import { createTemplate, templateRequest } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("updates only the provided fields and can clear optional ones", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	const t = await createTemplate(cookie, {
		name: "Before",
		designIds: [design.id],
		type: "course",
		duration: { value: 2, unit: "days" },
		description: "Text",
	});

	const res = await templateRequest(cookie, "PATCH", `/${t.id}`, {
		name: "After",
		duration: null,
		description: "",
	});

	expect(res.status).toBe(200);
	const body = CertificateTemplateResponseSchema.parse(await res.json());
	expect(body.name).toBe("After");
	expect(body.type).toBe("course");
	expect(body.duration).toBeNull();
	expect(body.description).toBeNull();
	expect(body.designIds).toEqual([design.id]);
});

test("replaces designs via designIds and via PUT /designs", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const a = await createDesign(cookie, { name: "A" });
	const b = await createDesign(cookie, { name: "B" });
	const t = await createTemplate(cookie, { name: "T", designIds: [a.id] });

	const patched = await templateRequest(cookie, "PATCH", `/${t.id}`, { designIds: [b.id] });
	expect(CertificateTemplateResponseSchema.parse(await patched.json()).designIds).toEqual([b.id]);

	const put = await templateRequest(cookie, "PUT", `/${t.id}/designs`, { designIds: [a.id, b.id] });
	expect(put.status).toBe(200);
	expect(
		CertificateTemplateResponseSchema.parse(await put.json()).designs.map((d) => d.name),
	).toEqual(["A", "B"]);

	// a detached design is no longer counted as used
	await templateRequest(cookie, "PUT", `/${t.id}/designs`, { designIds: [b.id] });
	expect((await (await request(cookie, "GET", `/${a.id}`)).json()).usedInTemplateCount).toBe(0);
});

test("rejects a taken name, private designs, empty bodies and other workspaces", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);
	const privateDesign = await createDesign(a.cookie, { name: "Private one" });
	await request(a.cookie, "PATCH", `/${privateDesign.id}`, { isPrivate: true });
	await createTemplate(a.cookie, { name: "Taken", designIds: [design.id] });
	const t = await createTemplate(a.cookie, { name: "Mine", designIds: [design.id] });

	expect((await templateRequest(a.cookie, "PATCH", `/${t.id}`, { name: "taken" })).status).toBe(
		409,
	);
	expect(
		(await templateRequest(a.cookie, "PUT", `/${t.id}/designs`, { designIds: [privateDesign.id] }))
			.status,
	).toBe(409);
	expect((await templateRequest(a.cookie, "PATCH", `/${t.id}`, {})).status).toBe(400);
	expect(
		(await templateRequest(a.cookie, "PUT", `/${t.id}/designs`, { designIds: [] })).status,
	).toBe(400);
	expect((await templateRequest(b.cookie, "PATCH", `/${t.id}`, { name: "Hijack" })).status).toBe(
		404,
	);

	// keeping its own name is not a conflict
	expect((await templateRequest(a.cookie, "PATCH", `/${t.id}`, { name: "MINE" })).status).toBe(200);
});
