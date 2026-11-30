import { eq, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { session } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

/** Points a session at a workspace. Membership must be checked by the caller. */
export async function setActiveWorkspace(
	sessionId: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<void> {
	await tx
		.update(session)
		.set({ activeWorkspaceId: workspaceId, updatedAt: sql`NOW()` })
		.where(eq(session.id, sessionId));
}
