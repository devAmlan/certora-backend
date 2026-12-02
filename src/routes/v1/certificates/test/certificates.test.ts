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

test("lists the recipients of unfinished drafts as draft rows", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	await issueTo(cookie, template.id, [["Ada Lovelace", "ada@example.com"]]);
	const draft = await startDraft(cookie, template.id);
	await addPeople(cookie, draft, [
		["Grace Hopper", "grace@example.com"],
		["Barbara Liskov", "barbara@example.com"],
	]);
	// a blank row isn't a recipient yet
	await api(cookie, "POST", `/issuances/${draft.id}/rows`, { rows: [{ values: {} }] });

	const list = async (query: string) =>
		PaginatedCertificateResponseSchema.parse(
			await (await api(cookie, "GET", `/certificates${query}`)).json(),
		);

	const all = await list("?sort=name");
	expect(all.data.map((c) => [c.name, c.status, c.issuanceId])).toEqual([
		["Ada Lovelace", "issued", null],
		["Barbara Liskov", "draft", draft.id],
		["Grace Hopper", "draft", draft.id],
	]);
	const drafted = all.data.find((c) => c.status === "draft");
	expect(drafted?.issueDate).toBeNull();
	expect(drafted?.recipient.email).toBe("barbara@example.com");

	// filters and pages work across both
	expect((await list("?status=draft")).pagination.total).toBe(2);
	expect((await list("?status=issued")).data.map((c) => c.name)).toEqual(["Ada Lovelace"]);
	expect((await list("?statusNot=draft")).pagination.total).toBe(1);
	expect((await list("?search=grace")).data.map((c) => c.name)).toEqual(["Grace Hopper"]);
	expect((await list("?issueDateTo=2999-01-01")).pagination.total).toBe(1);
	const page = await list("?sort=name&limit=1&offset=1");
	expect([page.data[0]?.name, page.pagination.total]).toEqual(["Barbara Liskov", 3]);

	// discarding the draft takes its rows off the list
	expect((await api(cookie, "DELETE", `/issuances/${draft.id}`)).status).toBe(204);
	expect((await list("")).pagination.total).toBe(1);
}, 30_000);
