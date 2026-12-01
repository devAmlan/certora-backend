import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { addPeople, api, setup, startDraft, waitForJob } from "@/routes/v1/issuances/test/helpers";
import { CertificateResponseSchema, PaginatedCertificateResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

async function issueTo(cookie: string, templateId: string, people: [string, string][]) {
	const issuance = await startDraft(cookie, templateId);
	await addPeople(cookie, issuance, people);
	await api(
		cookie,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{},
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);
	await waitForJob(cookie, issuance.id);
}

test("searches, filters and gets certificates; other workspaces see nothing", async () => {
	const { cookie, email, template } = await setup();
	const other = await getAuthCookie(app);
	created.push(email, other.email);
	await issueTo(cookie, template.id, [
		["Ada Lovelace", "ada@example.com"],
		["Alan Turing", "alan@example.com"],
	]);

	const list = async (query: string, as = cookie) =>
		PaginatedCertificateResponseSchema.parse(
			await (await api(as, "GET", `/certificates${query}`)).json(),
		);

	const all = await list("?sort=name");
	expect(all.data.map((c) => c.name)).toEqual(["Ada Lovelace", "Alan Turing"]);
	const code = all.data[0]?.code ?? "";
	expect((await list(`?search=${code.toLowerCase()}`)).data.map((c) => c.name)).toEqual([
		"Ada Lovelace",
	]);
	expect((await list("?search=ALAN@")).pagination.total).toBe(1);
	expect((await list(`?certificateTemplateId=${template.id}`)).pagination.total).toBe(2);
	expect((await list(`?certificateTemplateIdNot=${template.id}`)).pagination.total).toBe(0);
	expect((await list("?status=issued")).pagination.total).toBe(2);
	expect((await list("?status=expired")).pagination.total).toBe(0);
	expect((await list("?issueDateTo=2000-01-01")).pagination.total).toBe(0);
	expect((await list("", other.cookie)).pagination.total).toBe(0);

	const id = all.data[0]?.id;
	const one = CertificateResponseSchema.parse(
		await (await api(cookie, "GET", `/certificates/${id}`)).json(),
	);
	expect(one.verificationUrl).toEndWith(`/verify/${code}`);
	expect(one.recipient.email).toBe("ada@example.com");
	expect((await api(other.cookie, "GET", `/certificates/${id}`)).status).toBe(404);
	expect((await api(cookie, "GET", "/certificates?status=lost")).status).toBe(400);
}, 30_000);
