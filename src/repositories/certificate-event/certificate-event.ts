import { and, desc, eq, gte, lte, type SQL, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { certificate, certificateEvent, certificateTemplate } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type CertificateEventType = (typeof certificateEvent.$inferSelect)["type"];

export type CertificateEventCreateData = {
	workspaceId: string;
	certificateId: string;
	type: CertificateEventType;
	format?: string | null;
};

export async function create(data: CertificateEventCreateData, tx: DBOrTX = db): Promise<void> {
	await tx.insert(certificateEvent).values(data);
}

/** A recipient's engagement, newest first, with the certificate it happened on. */
export type RecipientActivity = {
	id: string;
	type: CertificateEventType;
	format: string | null;
	createdAt: Date;
	certificate: { id: string; code: string; name: string; certificateTemplateName: string };
};

export type RecipientActivityFilters = {
	limit: number;
	offset: number;
	type?: CertificateEventType;
	from?: Date;
	to?: Date;
};

export async function findForRecipient(
	recipientId: string,
	workspaceId: string,
	filters: RecipientActivityFilters,
	tx: DBOrTX = db,
): Promise<{ data: RecipientActivity[]; total: number }> {
	const conditions: SQL[] = [
		eq(certificateEvent.workspaceId, workspaceId),
		eq(certificate.recipientId, recipientId),
	];
	if (filters.type) conditions.push(eq(certificateEvent.type, filters.type));
	if (filters.from) conditions.push(gte(certificateEvent.createdAt, filters.from));
	if (filters.to) conditions.push(lte(certificateEvent.createdAt, filters.to));
	const where = and(...conditions);

	const [rows, [count]] = await Promise.all([
		tx
			.select({
				id: certificateEvent.id,
				type: certificateEvent.type,
				format: certificateEvent.format,
				createdAt: certificateEvent.createdAt,
				certificate: {
					id: certificate.id,
					code: certificate.code,
					name: certificate.name,
					certificateTemplateName: certificateTemplate.name,
				},
			})
			.from(certificateEvent)
			.innerJoin(certificate, eq(certificate.id, certificateEvent.certificateId))
			.innerJoin(certificateTemplate, eq(certificateTemplate.id, certificate.certificateTemplateId))
			.where(where)
			.orderBy(desc(certificateEvent.createdAt), desc(certificateEvent.id))
			.limit(filters.limit)
			.offset(filters.offset),
		tx
			.select({ total: sql<number>`COUNT(*)::int` })
			.from(certificateEvent)
			.innerJoin(certificate, eq(certificate.id, certificateEvent.certificateId))
			.where(where),
	]);
	return { data: rows, total: Number(count?.total ?? 0) };
}
