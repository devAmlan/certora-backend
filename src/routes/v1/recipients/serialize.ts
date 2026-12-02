import type { z } from "@hono/zod-openapi";
import type { RecipientActivity } from "@/repositories/certificate-event";
import type { RecipientWithStats } from "@/repositories/recipient";
import type { ActivityResponseSchema, RecipientResponseSchema } from "./schema";

export function toRecipientResponse(
	row: RecipientWithStats,
): z.output<typeof RecipientResponseSchema> {
	return {
		id: row.id,
		name: row.name,
		email: row.email,
		certificateCount: row.certificateCount,
		lastCertifiedAt: row.lastCertifiedAt?.toISOString() ?? null,
		createdAt: row.createdAt.toISOString(),
	};
}

export function toActivityResponse(
	row: RecipientActivity,
): z.output<typeof ActivityResponseSchema> {
	return {
		id: row.id,
		type: row.type,
		format: row.format,
		occurredAt: row.createdAt.toISOString(),
		certificate: row.certificate,
	};
}
