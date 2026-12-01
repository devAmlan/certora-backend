import { EXPIRES_ON, type IssuanceAttribute, RECIPIENT_EMAIL, RECIPIENT_NAME } from "./attributes";

/** lower-case letters and digits only, so "Recipient E-mail" and "recipient_email" compare equal */
function normalize(text: string): string {
	return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Common spreadsheet headings for the built-in attributes, beyond their label and placeholder. */
const ALIASES: Record<string, string[]> = {
	[RECIPIENT_NAME]: ["name", "fullname", "recipient", "participant", "attendee", "student"],
	[RECIPIENT_EMAIL]: ["email", "emailaddress", "mail", "recipientemailaddress"],
	[EXPIRES_ON]: ["expiry", "expires", "expirydate", "expirationdate", "expireson", "validuntil"],
};

/**
 * The attribute each header maps to (or `null`), matching the attribute's label, its placeholder
 * (with or without brackets) or a common alias. Each attribute is used for at most one header,
 * the first that matches.
 */
export function matchHeaders(
	headers: readonly string[],
	attributes: readonly IssuanceAttribute[],
): (string | null)[] {
	const lookup = new Map<string, string>();
	for (const attribute of attributes) {
		const keys = [
			attribute.label,
			attribute.placeholder,
			attribute.placeholder.slice(1, -1).split(".")[1] ?? "",
			...(ALIASES[attribute.placeholder] ?? []),
		];
		for (const key of keys) {
			const normalized = normalize(key);
			if (normalized && !lookup.has(normalized)) lookup.set(normalized, attribute.placeholder);
		}
	}
	const used = new Set<string>();
	return headers.map((header) => {
		const attribute = lookup.get(normalize(header));
		if (!attribute || used.has(attribute)) return null;
		used.add(attribute);
		return attribute;
	});
}
