import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { Hono } from "hono";
import { db } from "@/drizzle/db";
import { user, workspace, workspaceMember } from "@/drizzle/schema";

export const TEST_PASSWORD = "test-password-123";

export function uniqueTestEmail(): string {
	return `test-${randomUUID()}@example.com`;
}

/** Joins the `name=value` part of every Set-Cookie header into one Cookie header value. */
export function cookieFromResponse(res: Response): string {
	return res.headers
		.getSetCookie()
		.map((cookie) => cookie.split(";")[0])
		.join("; ");
}

/** Signs up a fresh user through the API and returns their session cookie and email. */
export async function getAuthCookie(app: Hono): Promise<{ cookie: string; email: string }> {
	const email = uniqueTestEmail();
	const res = await app.request("/v1/auth/sign-up", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ name: "Test User", email, password: TEST_PASSWORD }),
	});
	if (res.status !== 201) {
		throw new Error(`getAuthCookie: sign-up failed with ${res.status}: ${await res.text()}`);
	}
	return { cookie: cookieFromResponse(res), email };
}

/** Deletes a test user, the workspaces they belong to, and (by cascade) their sessions/accounts. */
export async function deleteTestUser(email: string): Promise<void> {
	const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
	if (!row) return;
	const memberships = await db
		.select({ workspaceId: workspaceMember.workspaceId })
		.from(workspaceMember)
		.where(eq(workspaceMember.userId, row.id));
	const workspaceIds = memberships.map((m) => m.workspaceId);
	if (workspaceIds.length > 0) {
		await db.delete(workspace).where(inArray(workspace.id, workspaceIds));
	}
	await db.delete(user).where(eq(user.id, row.id));
}
