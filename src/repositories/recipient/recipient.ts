import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { recipient } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type Recipient = typeof recipient.$inferSelect;

/**
 * Recipients for these emails (lowercased) in the workspace, creating missing ones. Existing
 * recipients keep their name. Returns email → recipient id.
 */
export async function upsertByEmail(
	workspaceId: string,
	people: { email: string; name: string }[],
	tx: DBOrTX = db,
): Promise<Map<string, string>> {
	if (people.length === 0) return new Map();
	const byEmail = new Map(people.map((p) => [p.email.trim().toLowerCase(), p.name.trim()]));
	await tx
		.insert(recipient)
		.values([...byEmail].map(([email, name]) => ({ workspaceId, email, name })))
		.onConflictDoNothing({ target: [recipient.workspaceId, recipient.email] });
	const rows = await tx
		.select({ id: recipient.id, email: recipient.email })
		.from(recipient)
		.where(
			and(eq(recipient.workspaceId, workspaceId), inArray(recipient.email, [...byEmail.keys()])),
		);
	return new Map(rows.map((row) => [row.email, row.id]));
}
