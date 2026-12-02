import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { addPeople, api, setup, startDraft, waitForJob } from "@/routes/v1/issuances/test/helpers";
import { PaginatedExportResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("an export shows in the exporter's history and downloads again; others can't see it", async () => {
	const { cookie, email, template } = await setup();
	const other = await getAuthCookie(app);
	created.push(email, other.email);

	const issuance = await startDraft(cookie, template.id);
	await addPeople(cookie, issuance, [["Ada Lovelace", "ada@example.com"]]);
	await api(
		cookie,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{},
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);
	await waitForJob(cookie, issuance.id);
	const certificates = PaginatedCertificateResponseSchema.parse(
		await (await api(cookie, "GET", "/certificates")).json(),
	);
	const ids = certificates.data.map((c) => c.id);

	const exported = await api(cookie, "POST", "/certificates/bulk-export", { ids, format: "csv" });
	expect(exported.status).toBe(200);
	const original = new Uint8Array(await exported.arrayBuffer());

	const history = PaginatedExportResponseSchema.parse(
		await (await api(cookie, "GET", "/exports")).json(),
	);
	expect(history.pagination.total).toBe(1);
	const [entry] = history.data;
	expect(entry?.format).toBe("csv");
	expect(entry?.itemCount).toBe(1);
	expect(entry?.sizeBytes).toBe(original.byteLength);

	const again = await api(cookie, "GET", `/exports/${entry?.id}/download`);
	expect(again.status).toBe(200);
	expect(again.headers.get("Content-Disposition")).toContain(entry?.fileName ?? "missing");
	expect(new Uint8Array(await again.arrayBuffer())).toEqual(original);

	const otherHistory = PaginatedExportResponseSchema.parse(
		await (await api(other.cookie, "GET", "/exports")).json(),
	);
	expect(otherHistory.pagination.total).toBe(0);
	expect((await api(other.cookie, "GET", `/exports/${entry?.id}/download`)).status).toBe(404);
}, 30_000);
