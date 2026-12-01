import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createDesign, joinWorkspace, request } from "@/routes/v1/designs/test/helpers";
import { CertificateTemplateResponseSchema } from "../schema";
import { createTemplate, templateRequest } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("owners and admins delete; members get 403; deleted templates 404", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const admin = await joinWorkspace(owner.cookie, "admin");
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(admin.email, member.email);
	const design = await createDesign(owner.cookie);
	const t1 = await createTemplate(owner.cookie, { name: "One", designIds: [design.id] });
	const t2 = await createTemplate(owner.cookie, { name: "Two", designIds: [design.id] });

	expect((await templateRequest(member.cookie, "DELETE", `/${t1.id}`)).status).toBe(403);
	expect((await templateRequest(admin.cookie, "DELETE", `/${t1.id}`)).status).toBe(204);
	expect((await templateRequest(owner.cookie, "DELETE", `/${t2.id}`)).status).toBe(204);
	expect((await templateRequest(owner.cookie, "GET", `/${t1.id}`)).status).toBe(404);
	expect((await templateRequest(owner.cookie, "DELETE", `/${t1.id}`)).status).toBe(404);

	// archived templates no longer hold on to the design
	expect((await request(owner.cookie, "DELETE", `/${design.id}`)).status).toBe(204);
});

test("copies details and designs with numbered default names", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const design = await createDesign(cookie);
	const original = await createTemplate(cookie, {
		name: "AI Notes",
		designIds: [design.id],
		level: "advanced",
		skills: ["Prompting"],
	});

	const first = await templateRequest(cookie, "POST", `/${original.id}/copy`);
	expect(first.status).toBe(201);
	const copy = CertificateTemplateResponseSchema.parse(await first.json());
	expect(copy.id).not.toBe(original.id);
	expect(copy.name).toBe("Copy of AI Notes");
	expect(copy.level).toBe("advanced");
	expect(copy.skills).toEqual(["Prompting"]);
	expect(copy.designIds).toEqual([design.id]);

	const second = CertificateTemplateResponseSchema.parse(
		await (await templateRequest(cookie, "POST", `/${original.id}/copy`)).json(),
	);
	expect(second.name).toBe("Copy of AI Notes (2)");

	const named = await templateRequest(cookie, "POST", `/${original.id}/copy`, {
		name: "Spring cohort",
	});
	expect(CertificateTemplateResponseSchema.parse(await named.json()).name).toBe("Spring cohort");
	expect(
		(await templateRequest(cookie, "POST", `/${original.id}/copy`, { name: "ai notes" })).status,
	).toBe(409);
});
