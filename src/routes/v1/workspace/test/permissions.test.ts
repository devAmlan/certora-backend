import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { cookieFromResponse, deleteTestUser } from "@/libs/utils/cookie-bun-test";
import { MeResponseSchema } from "@/routes/v1/auth/schema";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { PaginatedExportResponseSchema } from "@/routes/v1/exports/schema";
import { addPeople, api, setup, startDraft, waitForJob } from "@/routes/v1/issuances/test/helpers";
import { MemberSchema, PermissionSettingsResponseSchema } from "../schema";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

const TEAMMATE_PASSWORD = "teammate-password-1";

/** each test makes ~25 requests against the dev database */
const TIMEOUT = 60_000;

/** An owner with one issued certificate, and an admin teammate signed in to the owner's workspace. */
async function ownerWithAdmin() {
	const { cookie: owner, email, template } = await setup();
	created.push(email);
	const issuance = await startDraft(owner, template.id);
	await addPeople(owner, issuance, [["Ada Lovelace", "ada@example.com"]]);
	await api(
		owner,
		"POST",
		`/issuances/${issuance.id}/issue`,
		{},
		{ "Idempotency-Key": `test-${crypto.randomUUID()}` },
	);
	await waitForJob(owner, issuance.id);
	const ids = PaginatedCertificateResponseSchema.parse(
		await (await api(owner, "GET", "/certificates")).json(),
	).data.map((c) => c.id);

	const adminEmail = `test-${crypto.randomUUID()}@example.com`;
	created.push(adminEmail);
	const added = await api(owner, "POST", "/workspace/members", {
		name: "Admin Teammate",
		email: adminEmail,
		password: TEAMMATE_PASSWORD,
		role: "admin",
	});
	expect(added.status).toBe(201);
	const adminId = MemberSchema.parse(((await added.json()) as { member: unknown }).member).userId;
	const ownerMe = MeResponseSchema.parse(await (await api(owner, "GET", "/auth/me")).json());

	const signIn = await app.request("/v1/auth/sign-in", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email: adminEmail, password: TEAMMATE_PASSWORD }),
	});
	const admin = cookieFromResponse(signIn);
	await api(admin, "POST", `/workspaces/${ownerMe.activeWorkspaceId}/activate`);
	return { owner, admin, adminId, ownerId: ownerMe.user.id, ids };
}

const canExport = async (cookie: string, ids: string[]) =>
	(await api(cookie, "POST", "/certificates/bulk-export", { ids, format: "csv" })).status;

const meExport = async (cookie: string) =>
	MeResponseSchema.parse(await (await api(cookie, "GET", "/auth/me")).json()).permissions[
		"certificate.export"
	];

test(
	"the owner turns export off for a role, then makes an exception for one person",
	async () => {
		const { owner, admin, adminId, ids } = await ownerWithAdmin();

		// default: admins can export
		expect(await meExport(admin)).toBe(true);
		expect(await canExport(admin, ids)).toBe(200);
		const [earlier] = PaginatedExportResponseSchema.parse(
			await (await api(admin, "GET", "/exports")).json(),
		).data;

		// role off: every download path is blocked, including re-downloading an earlier export
		const roleOff = await api(owner, "PUT", "/workspace/permissions/roles/admin", {
			"certificate.export": false,
		});
		expect(roleOff.status).toBe(200);
		expect(
			PermissionSettingsResponseSchema.parse(await roleOff.json()).roles.admin[
				"certificate.export"
			],
		).toBe(false);
		expect(await meExport(admin)).toBe(false);
		expect(await canExport(admin, ids)).toBe(403);
		expect((await api(admin, "GET", `/certificates/${ids[0]}/download`)).status).toBe(403);
		expect((await api(admin, "GET", `/exports/${earlier?.id}/download`)).status).toBe(403);
		// the owner is never affected
		expect(await canExport(owner, ids)).toBe(200);

		// a personal exception wins over the role
		const allow = await api(owner, "PUT", `/workspace/permissions/members/${adminId}`, {
			"certificate.export": true,
		});
		expect(allow.status).toBe(200);
		expect(PermissionSettingsResponseSchema.parse(await allow.json()).members).toEqual([
			{ userId: adminId, overrides: { "certificate.export": true } },
		]);
		expect(await canExport(admin, ids)).toBe(200);

		// clearing it falls back to the role (off)
		await api(owner, "PUT", `/workspace/permissions/members/${adminId}`, {
			"certificate.export": null,
		});
		expect(await canExport(admin, ids)).toBe(403);

		// and a block wins even when the role allows it
		await api(owner, "PUT", "/workspace/permissions/roles/admin", { "certificate.export": true });
		await api(owner, "PUT", `/workspace/permissions/members/${adminId}`, {
			"certificate.export": false,
		});
		expect(await canExport(admin, ids)).toBe(403);
	},
	TIMEOUT,
);

test(
	"only the owner manages permissions, and the owner can't be restricted",
	async () => {
		const { owner, admin, ownerId } = await ownerWithAdmin();

		expect((await api(admin, "GET", "/workspace/permissions")).status).toBe(403);
		expect(
			(
				await api(admin, "PUT", "/workspace/permissions/roles/member", {
					"certificate.export": false,
				})
			).status,
		).toBe(403);
		expect(
			(
				await api(owner, "PUT", `/workspace/permissions/members/${ownerId}`, {
					"certificate.export": false,
				})
			).status,
		).toBe(400);
		expect(
			(
				await api(owner, "PUT", "/workspace/permissions/roles/owner", {
					"certificate.export": false,
				})
			).status,
		).toBe(400);
		expect(
			(
				await api(owner, "PUT", `/workspace/permissions/members/${crypto.randomUUID()}`, {
					"certificate.export": false,
				})
			).status,
		).toBe(404);

		const settings = PermissionSettingsResponseSchema.parse(
			await (await api(owner, "GET", "/workspace/permissions")).json(),
		);
		expect(settings.permissions.map((p) => p.key)).toEqual(["certificate.export"]);
		expect(settings.roles.owner["certificate.export"]).toBe(true);
		expect(settings.members).toEqual([]);
	},
	TIMEOUT,
);

test(
	"/auth/me lists every permission, matching what the API allows",
	async () => {
		const { owner, admin, ids } = await ownerWithAdmin();
		const me = async (cookie: string) =>
			MeResponseSchema.parse(await (await api(cookie, "GET", "/auth/me")).json()).permissions;

		const ownerPermissions = await me(owner);
		const adminPermissions = await me(admin);
		expect(ownerPermissions["certificate.approve"]).toBe(true);
		expect(adminPermissions["certificate.approve"]).toBe(false);
		expect(adminPermissions["certificate.delete"]).toBe(true);
		expect(adminPermissions["member.manage"]).toBe(false);

		// the API agrees: an admin can't approve
		expect((await api(admin, "POST", "/certificates/bulk-approve", { ids })).status).toBe(403);
	},
	TIMEOUT,
);
