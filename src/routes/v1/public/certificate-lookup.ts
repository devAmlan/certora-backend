import { OpenStatusApiError } from "@/libs/errors/main-util";
import { type CertificateWithRelations, findIssuedByCode } from "@/repositories/certificate";

/** An issued certificate by code, or 404 (unknown, deleted, draft or scheduled look the same). */
export async function issuedCertificateOr404(code: string): Promise<CertificateWithRelations> {
	const certificate = await findIssuedByCode(code);
	if (!certificate) {
		throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Certificate not found" });
	}
	return certificate;
}
