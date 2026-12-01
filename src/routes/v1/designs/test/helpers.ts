import { app } from "@/app";
import type { WorkspaceRole } from "@/libs/rbac";
import { getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { addMember } from "@/repositories/workspace";
import { MeResponseSchema } from "@/routes/v1/auth/schema";
import { DesignResponseSchema } from "../schema";

export const sampleDocument = {
	schemaVersion: 1,
	page: { size: "a4", orientation: "landscape" },
	elements: [
		{
			id: "title",
			kind: "text",
			x: 100,
			y: 80,
			width: 600,
			text: "Certificate of Completion",
			fontSize: 40,
			fontWeight: 700,
			fontFamily: "serif",
			isUppercase: false,
			isItalic: false,
			letterSpacing: 0,
			color: "#111827",
		},
		{
			id: "name",
			kind: "text",
			x: 100,
			y: 200,
			width: 600,
			text: "[recipient.name]",
			fontSize: 32,
			fontWeight: 400,
			fontFamily: "script",
			isUppercase: false,
			isItalic: false,
			letterSpacing: 0,
			color: "#111827",
		},
		{
			id: "qr",
			kind: "qr",
			x: 900,
			y: 600,
			width: 120,
			source: "verification",
			value: "[certificate.verification_url]",
			color: "#000000",
		},
	],
};

export function request(cookie: string, method: string, path: string, body?: unknown) {
	return app.request(`/v1/designs${path}`, {
		method,
		headers: {
			Cookie: cookie,
			...(body === undefined ? {} : { "Content-Type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

export async function createDesign(cookie: string, overrides: Record<string, unknown> = {}) {
	const res = await request(cookie, "POST", "", {
		name: "My design",
		kind: "certificate",
		document: sampleDocument,
		...overrides,
	});
	if (res.status !== 201) throw new Error(`createDesign failed: ${res.status} ${await res.text()}`);
	return DesignResponseSchema.parse(await res.json());
}

export async function getMe(cookie: string) {
	const res = await app.request("/v1/auth/me", { headers: { Cookie: cookie } });
	return MeResponseSchema.parse(await res.json());
}

/** Signs up a second user, adds them to `ownerCookie`'s active workspace with `role`, and activates it for them. */
export async function joinWorkspace(ownerCookie: string, role: WorkspaceRole) {
	const other = await getAuthCookie(app);
	const workspaceId = (await getMe(ownerCookie)).activeWorkspaceId;
	await addMember({ workspaceId, userId: (await getMe(other.cookie)).user.id, role });
	await app.request(`/v1/workspaces/${workspaceId}/activate`, {
		method: "POST",
		headers: { Cookie: other.cookie },
	});
	return other;
}
