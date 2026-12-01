import { eq } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { account, user } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type User = typeof user.$inferSelect;

export type CredentialUserCreateData = {
	name: string;
	/** stored lower-cased, as better-auth compares on sign-in */
	email: string;
	/** hashed with better-auth's `hashPassword` */
	passwordHash: string;
};

export async function findByEmail(email: string, tx: DBOrTX = db): Promise<User | null> {
	const [row] = await tx.select().from(user).where(eq(user.email, email.toLowerCase()));
	return row ?? null;
}

/**
 * Creates an email-and-password account the way better-auth's sign-up does (a `user` row plus a
 * `credential` account holding the password hash), but without its hooks, so no personal
 * workspace is created. The caller adds the user to a workspace in the same transaction.
 */
export async function createCredentialUser(
	data: CredentialUserCreateData,
	tx: DBOrTX = db,
): Promise<User> {
	const [created] = await tx
		.insert(user)
		.values({ name: data.name, email: data.email.toLowerCase(), emailVerified: false })
		.returning();
	if (!created) throw new Error("Failed to create user");
	await tx.insert(account).values({
		accountId: created.id,
		providerId: "credential",
		userId: created.id,
		password: data.passwordHash,
	});
	return created;
}
