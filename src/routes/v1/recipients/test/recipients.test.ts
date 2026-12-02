import { afterEach, expect, test } from "bun:test";
import { deleteTestUser } from "@/libs/utils/cookie-bun-test";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { addPeople, api, setup, startDraft, waitForJob } from "@/routes/v1/issuances/test/helpers";
import {
	BulkDeleteRecipientsResponseSchema,
	PaginatedActivityResponseSchema,
	PaginatedRecipientResponseSchema,
	RecipientDetailResponseSchema,
} from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("lists, filters, renames and deletes recipients with their certificates", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);
	await addPeople(cookie, issuance, [
		["Ada Lovelace", "ada@example.com"],
		["Alan Turing", "alan@example.com"],
	]);
	await api(
		cookie,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{},
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);
	await waitForJob(cookie, issuance.id);

	const list = async (query = "") =>
		PaginatedRecipientResponseSchema.parse(
			await (await api(cookie, "GET", `/recipients${query}`)).json(),
		);

	const all = await list("?sort=name&status=issued");
	expect(all.data.map((r) => r.name)).toEqual(["Ada Lovelace", "Alan Turing"]);
	expect(all.data[0]?.certificateCount).toBe(1);
	expect(all.data[0]?.lastCertifiedAt).not.toBeNull();
	expect((await list("?search=turing")).pagination.total).toBe(1);
	expect((await list("?status=draft")).pagination.total).toBe(0);
	await list("?sort=-lastCertifiedAt");

	const ada = all.data[0];
	const renamed = await api(cookie, "PATCH", `/recipients/${ada?.id}`, { name: "Ada King" });
	expect(renamed.status).toBe(200);
	const detail = RecipientDetailResponseSchema.parse(
		await (await api(cookie, "GET", `/recipients/${ada?.id}`)).json(),
	);
	expect(detail.name).toBe("Ada King");

	const certificates = PaginatedCertificateResponseSchema.parse(
		await (await api(cookie, "GET", `/recipients/${ada?.id}/certificates`)).json(),
	);
	expect(certificates.pagination.total).toBe(1);
	const activity = PaginatedActivityResponseSchema.parse(
		await (await api(cookie, "GET", `/recipients/${ada?.id}/activity`)).json(),
	);
	expect(activity.pagination.total).toBe(0);

	const deleted = BulkDeleteRecipientsResponseSchema.parse(
		await (
			await api(cookie, "POST", "/recipients/bulk-delete", { ids: all.data.map((r) => r.id) })
		).json(),
	);
	expect(deleted).toEqual({ deletedRecipients: 2, deletedCertificates: 2 });
	expect((await list()).pagination.total).toBe(0);
	expect((await api(cookie, "GET", `/recipients/${ada?.id}`)).status).toBe(404);
}, 60_000);
