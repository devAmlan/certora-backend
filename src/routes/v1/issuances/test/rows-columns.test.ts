import { afterEach, expect, test } from "bun:test";
import { deleteTestUser } from "@/libs/utils/cookie-bun-test";
import { IssuanceColumnSchema, IssuanceRowSchema, PaginatedRowsResponseSchema } from "../schema";
import { addPeople, api, setup, startDraft } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("validates rows: required, email format and duplicate emails (case-insensitive)", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);

	const rows = await addPeople(cookie, issuance, [
		["Ada", "ada@example.com"],
		["Alan", "ALAN@example.com"],
		["Alan again", "alan@example.com"],
		["", "not-an-email"],
	]);

	expect(rows.map((r) => r.isValid)).toEqual([true, false, false, false]);
	expect(rows[1]?.errors[0]?.message).toContain("more than once");
	expect(rows[3]?.errors.map((e) => e.message)).toEqual([
		"Recipient Name is required",
		"Enter a valid email",
	]);

	// deleting one duplicate makes the other valid
	await api(cookie, "DELETE", `/issuances/${issuance.id}/rows/${rows[2]?.id}`);
	const list = PaginatedRowsResponseSchema.parse(
		await (await api(cookie, "GET", `/issuances/${issuance.id}/rows?validity=valid`)).json(),
	);
	expect(list.pagination.total).toBe(2);
});

test("patching a cell re-validates the row", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);
	const [row] = await addPeople(cookie, issuance, [["Ada", "nope"]]);
	const emailColumn = issuance.columns[1];

	const res = await api(cookie, "PATCH", `/issuances/${issuance.id}/rows/${row?.id}`, {
		values: { [emailColumn?.id ?? ""]: "ada@example.com" },
	});

	expect(res.status).toBe(200);
	const patched = IssuanceRowSchema.parse(await res.json());
	expect(patched.isValid).toBe(true);
	expect(Object.values(patched.values)).toEqual(["Ada", "ada@example.com"]);
});

test("columns: add, map, skip and protect required ones", async () => {
	const { cookie, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(cookie, template.id);
	const [nameColumn] = issuance.columns;
	const [row] = await addPeople(cookie, issuance, [["Ada", "ada@example.com"]]);

	const added = await api(cookie, "POST", `/issuances/${issuance.id}/columns`, {
		title: "Expires",
		attribute: "[certificate.expires_on]",
	});
	expect(added.status).toBe(201);
	const expires = IssuanceColumnSchema.parse(await added.json());

	// a past expiry makes the row invalid; skipping the column makes it valid again
	await api(cookie, "PATCH", `/issuances/${issuance.id}/rows/${row?.id}`, {
		values: { [expires.id]: "2000-01-01" },
	});
	const rows = async () =>
		PaginatedRowsResponseSchema.parse(
			await (await api(cookie, "GET", `/issuances/${issuance.id}/rows`)).json(),
		).data;
	expect((await rows())[0]?.errors[0]?.message).toBe("Must be after the issue date");
	await api(cookie, "PATCH", `/issuances/${issuance.id}/columns/${expires.id}`, {
		attribute: null,
	});
	expect((await rows())[0]?.isValid).toBe(true);

	expect(
		(
			await api(cookie, "POST", `/issuances/${issuance.id}/columns`, {
				title: "Dup",
				attribute: "[recipient.name]",
			})
		).status,
	).toBe(409);
	expect(
		(await api(cookie, "DELETE", `/issuances/${issuance.id}/columns/${nameColumn?.id}`)).status,
	).toBe(409);
	expect(
		(
			await api(cookie, "PATCH", `/issuances/${issuance.id}/columns/${nameColumn?.id}`, {
				attribute: null,
			})
		).status,
	).toBe(409);
	expect(
		(
			await api(cookie, "POST", `/issuances/${issuance.id}/columns`, {
				title: "X",
				attribute: "[custom.nope]",
			})
		).status,
	).toBe(400);
	expect(
		(await api(cookie, "DELETE", `/issuances/${issuance.id}/columns/${expires.id}`)).status,
	).toBe(204);
});
