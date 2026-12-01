import { afterEach, expect, test } from "bun:test";
import { deleteTestUser } from "@/libs/utils/cookie-bun-test";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { IssueResponseSchema } from "../schema";
import { addPeople, api, setup, startDraft, waitForJob } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("previews a valid row as PNG and PDF; 409 without valid rows", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);

	expect((await api(cookie, "GET", `/issuances/${issuance.id}/preview`)).status).toBe(409);
	await addPeople(cookie, issuance, [["Ada Lovelace", "ada@example.com"]]);

	const png = await api(cookie, "GET", `/issuances/${issuance.id}/preview`);
	expect(png.status).toBe(200);
	expect(png.headers.get("Content-Type")).toBe("image/png");
	expect([...new Uint8Array(await png.arrayBuffer()).subarray(0, 4)]).toEqual([
		0x89, 0x50, 0x4e, 0x47,
	]);

	const pdf = await api(cookie, "GET", `/issuances/${issuance.id}/preview?format=pdf`);
	expect(pdf.headers.get("Content-Type")).toBe("application/pdf");
	expect(
		Buffer.from(await pdf.arrayBuffer())
			.subarray(0, 5)
			.toString(),
	).toBe("%PDF-");
}, 30_000);

test("issues valid rows once per idempotency key and lists the certificates", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);
	await addPeople(cookie, issuance, [
		["Ada Lovelace", "ada@example.com"],
		["Alan Turing", "alan@example.com"],
		["Broken", "nope"],
	]);
	const key = { "Idempotency-Key": `test-${crypto.randomUUID()}` };

	expect((await api(cookie, "POST", `/issuances/${issuance.id}/issue`, {})).status).toBe(400); // no key
	const first = await api(cookie, "POST", `/issuances/${issuance.id}/issue`, {}, key);
	expect(first.status).toBe(202);
	const result = IssueResponseSchema.parse(await first.json());
	expect([result.issuableRowCount, result.skippedRowCount]).toEqual([2, 1]);

	const again = IssueResponseSchema.parse(
		await (await api(cookie, "POST", `/issuances/${issuance.id}/issue`, {}, key)).json(),
	);
	expect(again.jobId).toBe(result.jobId);

	const job = await waitForJob(cookie, issuance.id);
	expect(job).toMatchObject({ status: "succeeded", total: 2, processed: 2 });

	const other = { "Idempotency-Key": `test-${crypto.randomUUID()}` };
	expect((await api(cookie, "POST", `/issuances/${issuance.id}/issue`, {}, other)).status).toBe(
		409,
	);
	expect(
		(await api(cookie, "POST", `/issuances/${issuance.id}/rows`, { rows: [{ values: {} }] }))
			.status,
	).toBe(409);

	const certificates = PaginatedCertificateResponseSchema.parse(
		await (await api(cookie, "GET", "/certificates")).json(),
	);
	expect(certificates.pagination.total).toBe(2);
	expect(
		certificates.data.every((c) => c.status === "issued" && /^[A-Z0-9]{16}$/.test(c.code)),
	).toBe(true);
	expect(certificates.data.map((c) => c.certificateTemplate.id)).toEqual([
		template.id,
		template.id,
	]);

	const usage = await (await api(cookie, "GET", "/workspace/usage")).json();
	expect(usage.certificates.used).toBe(2);
}, 30_000);

test("refuses to issue beyond the plan's yearly limit (422)", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);
	// the free plan allows 250 a year
	await addPeople(
		cookie,
		issuance,
		Array.from({ length: 251 }, (_, i): [string, string] => [`Person ${i}`, `p${i}@example.com`]),
	);

	const res = await api(
		cookie,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{},
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);

	expect(res.status).toBe(422);
	expect((await res.json()).message).toContain("250 left");
}, 60_000);

test("rejects an expiration date before the issue date", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);
	await addPeople(cookie, issuance, [["Ada", "ada@example.com"]]);

	const res = await api(
		cookie,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{ issueDate: "2026-06-01", expirationDate: "2026-05-01" },
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);

	expect(res.status).toBe(400);
});
