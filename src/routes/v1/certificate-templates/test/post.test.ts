import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createDesign, joinWorkspace, request } from "@/routes/v1/designs/test/helpers";
import { CertificateTemplateResponseSchema } from "../schema";
import { createTemplate, templateRequest } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("creates a template with all fields and its designs in order", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const a = await createDesign(cookie, { name: "A" });
	const b = await createDesign(cookie, { name: "B" });

	const res = await templateRequest(cookie, "POST", "", {
		name: "  The AI Notes ",
		designIds: [b.id, a.id, b.id],
		type: "course",
		level: "intermediate",
		format: "online",
		duration: { value: 12, unit: "hours" },
		description: "A hands-on programme",
		skills: [" Prompting ", "Note-taking"],
	});

	expect(res.status).toBe(201);
	const parsed = CertificateTemplateResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	const t = parsed.data;
	expect(t.name).toBe("The AI Notes");
	expect(t.designIds).toEqual([b.id, a.id]);
	expect(t.designs.map((d) => d.name)).toEqual(["B", "A"]);
	expect(t.duration).toEqual({ value: 12, unit: "hours" });
	expect(t.skills).toEqual(["Prompting", "Note-taking"]);
	expect(t.issuedCount).toBe(0);

	// the design now reports it is used
	const design = await (await request(cookie, "GET", `/${a.id}`)).json();
	expect(design.usedInTemplateCount).toBe(1);
});

test("optional fields default to null/empty and a member can create", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(member.email);
	const design = await createDesign(owner.cookie);

	const t = await createTemplate(member.cookie, { name: "Minimal", designIds: [design.id] });

	expect(t.type).toBeNull();
	expect(t.description).toBeNull();
	expect(t.duration).toBeNull();
	expect(t.skills).toEqual([]);
});

test("names are unique per workspace, ignoring case", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	await createTemplate(cookie, { name: "Onboarding", designIds: [design.id] });

	const res = await templateRequest(cookie, "POST", "", {
		name: "ONBOARDING",
		designIds: [design.id],
	});

	expect(res.status).toBe(409);
	expect(ErrorSchema.parse(await res.json()).code).toBe("CONFLICT");
});

test("a deleted template's name can be reused", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	const first = await createTemplate(cookie, { name: "Reused", designIds: [design.id] });
	await templateRequest(cookie, "DELETE", `/${first.id}`);

	const res = await templateRequest(cookie, "POST", "", { name: "Reused", designIds: [design.id] });

	expect(res.status).toBe(201);
});

test("rejects private designs with 409 and unknown or foreign designs with 404", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const privateDesign = await createDesign(a.cookie, { name: "Secret draft" });
	await request(a.cookie, "PATCH", `/${privateDesign.id}`, { isPrivate: true });
	const foreign = await createDesign(b.cookie);

	const priv = await templateRequest(a.cookie, "POST", "", {
		name: "T1",
		designIds: [privateDesign.id],
	});
	expect(priv.status).toBe(409);
	expect((await priv.json()).message).toContain("Secret draft");

	const other = await templateRequest(a.cookie, "POST", "", {
		name: "T2",
		designIds: [foreign.id],
	});
	expect(other.status).toBe(404);
});

test("returns 400 for invalid input", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);

	for (const body of [
		{ name: "", designIds: [design.id] },
		{ name: "No designs", designIds: [] },
		{ name: "Bad type", designIds: [design.id], type: "webinar" },
		{ name: "Bad duration", designIds: [design.id], duration: { value: -1, unit: "hours" } },
		{ name: "Long skill", designIds: [design.id], skills: ["x".repeat(51)] },
		{ name: "Long description", designIds: [design.id], description: "x".repeat(2001) },
	]) {
		expect((await templateRequest(cookie, "POST", "", body)).status).toBe(400);
	}
	expect((await templateRequest(cookie, "POST", "")).status).toBe(400);
});
