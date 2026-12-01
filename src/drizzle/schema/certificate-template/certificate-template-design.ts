import { sql } from "drizzle-orm";
import { index, integer, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { design } from "../design/design";
import { certificateTemplate } from "./certificate-template";

/** Designs attached to a certificate template, in display order. */
export const certificateTemplateDesign = pgTable(
	"certificate_template_design",
	{
		certificateTemplateId: uuid("certificate_template_id")
			.notNull()
			.references(() => certificateTemplate.id, { onDelete: "cascade" }),
		designId: uuid("design_id")
			.notNull()
			.references(() => design.id, { onDelete: "cascade" }),
		position: integer("position").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.certificateTemplateId, t.designId] }),
		index("certificate_template_design_design_id_idx").on(t.designId),
	],
);
