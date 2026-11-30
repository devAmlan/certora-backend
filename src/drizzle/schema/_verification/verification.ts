import { sql } from "drizzle-orm";
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const verification = pgTable(
	"verification",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [index("verification_identifier_idx").on(t.identifier)],
);
