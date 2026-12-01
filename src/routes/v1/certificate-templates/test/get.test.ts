import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createDesign } from "@/routes/v1/designs/test/helpers";
import {
	CertificateTemplateOptionsResponseSchema,
	CertificateTemplateResponseSchema,
} from "../schema";
import { createTemplate, templateRequest } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("returns one template; another workspace gets 404", async () => {
	const a = await getAuthCookie(app);
	const b = await getAuthCookie(app);
	created.push(a.email, b.email);
	const design = await createDesign(a.cookie);
	const template = await createTemplate(a.cookie, { name: "Mine", designIds: [design.id] });

	const res = await templateRequest(a.cookie, "GET", `/${template.id}`);
	expect(res.status).toBe(200);
	expect(CertificateTemplateResponseSchema.parse(await res.json()).id).toBe(template.id);

	expect((await templateRequest(b.cookie, "GET", `/${template.id}`)).status).toBe(404);
	expect((await templateRequest(a.cookie, "GET", "/not-a-uuid")).status).toBe(400);
});

test("serves form options", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await templateRequest(cookie, "GET", "/options");

	expect(res.status).toBe(200);
	const body = CertificateTemplateOptionsResponseSchema.parse(await res.json());
	expect(body.types).toContainEqual({ value: "course", label: "Course" });
	expect(body.durationUnits.map((u) => u.value)).toEqual([
		"minutes",
		"hours",
		"days",
		"weeks",
		"months",
		"years",
	]);
});

test("requires sign-in", async () => {
	expect((await templateRequest("", "GET", "")).status).toBe(401);
});
