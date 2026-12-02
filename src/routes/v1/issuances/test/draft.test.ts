import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { StarterColumnsResponseSchema } from "@/routes/v1/certificate-templates/schema";
import { sampleDocument } from "@/routes/v1/designs/test/helpers";
import { IssuanceResponseSchema } from "../schema";
import { api, setup, startDraft } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("starts a draft with columns for the attributes the design needs", async () => {
	const document = {
		...sampleDocument,
		customAttributes: [
			{
				placeholder: "[custom.course_level]",
				label: "Course Level",
				group: "custom",
				type: "text",
				scope: "certificate",
				dateFormat: null,
				isCustom: true,
			},
		],
		elements: [
			...sampleDocument.elements,
			{
				id: "lvl",
				kind: "text",
				x: 0,
				y: 0,
				width: 300,
				text: "Level [custom.course_level] until [certificate.expires_on]",
				fontSize: 12,
				fontWeight: 400,
				fontFamily: "sans",
				isUppercase: false,
				isItalic: false,
				letterSpacing: 0,
				color: "#111111",
			},
		],
	};
	const { cookie, email, template, design } = await setup({ document });
	created.push(email);

	const issuance = await startDraft(cookie, template.id);

	expect(issuance.status).toBe("draft");
	expect(issuance.designId).toBe(design.id);
	expect(issuance.columns.map((c) => [c.attribute, c.isRequired])).toEqual([
		["[recipient.name]", true],
		["[recipient.email]", true],
		["[custom.course_level]", true],
	]);
	expect(issuance.availableAttributes.map((a) => a.placeholder)).toContain("[custom.course_level]");

	// the spreadsheet template offers the same columns as manual entry
	const starter = StarterColumnsResponseSchema.parse(
		await (await api(cookie, "GET", `/certificate-templates/${template.id}/columns`)).json(),
	);
	expect(starter.columns).toEqual(
		issuance.columns.map(({ title, attribute, isRequired }) => ({
			title,
			attribute: attribute ?? "",
			isRequired,
		})),
	);
	expect(starter.columns.map((c) => c.title)).toEqual([
		"Recipient Name",
		"Recipient Email",
		"Course Level",
	]);
	const fetched = await api(cookie, "GET", `/issuances/${issuance.id}`);
	expect(IssuanceResponseSchema.parse(await fetched.json()).rowCount).toBe(0);
});

test("rejects missing consent, spreadsheet, unknown templates and other workspaces", async () => {
	const { cookie, email, template } = await setup();
	const other = await getAuthCookie(app);
	created.push(email, other.email);

	const body = { certificateTemplateId: template.id, method: "manual", hasConsent: true };
	expect((await api(cookie, "POST", "/issuances", { ...body, hasConsent: false })).status).toBe(
		400,
	);
	expect((await api(cookie, "POST", "/issuances", { ...body, method: "spreadsheet" })).status).toBe(
		400,
	);
	expect((await api(other.cookie, "POST", "/issuances", body)).status).toBe(404);
	const issuance = await startDraft(cookie, template.id);
	expect((await api(other.cookie, "GET", `/issuances/${issuance.id}`)).status).toBe(404);
});

test("discards a draft", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);

	expect((await api(cookie, "DELETE", `/issuances/${issuance.id}`)).status).toBe(204);
	expect((await api(cookie, "GET", `/issuances/${issuance.id}`)).status).toBe(404);
});
