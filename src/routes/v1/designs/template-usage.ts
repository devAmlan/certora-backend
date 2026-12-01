import { OpenStatusApiError } from "@/libs/errors/main-util";
import { findTemplateNamesUsingDesign } from "@/repositories/certificate-template";

const MAX_NAMES = 3;

/**
 * Throws `CONFLICT` when certificate templates use the design, naming them. Call only after
 * checking the caller can see the design (so a hidden design stays a 404).
 */
export async function assertNotUsedByTemplates(designId: string, action: string): Promise<void> {
	const names = await findTemplateNamesUsingDesign(designId);
	if (names.length === 0) return;
	const listed = names
		.slice(0, MAX_NAMES)
		.map((name) => `“${name}”`)
		.join(", ");
	const more = names.length > MAX_NAMES ? ` and ${names.length - MAX_NAMES} more` : "";
	throw new OpenStatusApiError({
		code: "CONFLICT",
		message: `Cannot ${action}: it is used by ${names.length} certificate template(s) (${listed}${more}). Detach it from them first.`,
	});
}
