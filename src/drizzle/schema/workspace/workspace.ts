import { sql } from "drizzle-orm";
import { boolean, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const workspacePlan = pgEnum("workspace_plan", ["free", "pro", "business"]);

export const workspace = pgTable("workspace", {
	id: uuid("id").primaryKey().defaultRandom(),
	name: text("name").notNull(),
	plan: workspacePlan("plan").default("free").notNull(),
	supportEmail: text("support_email"),
	createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	isArchived: boolean("is_archived").default(false).notNull(),
});
