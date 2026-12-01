import { db } from "@/drizzle/db";
import { certificateEvent } from "@/drizzle/schema";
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
