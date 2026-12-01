/**
 * Attributes an issuance collects per recipient, derived from the design document. Mirrors the
 * frontend's built-in attributes (`features/design-editor/attributes.ts`).
 */

export type AttributeType = "text" | "date" | "email";

export type IssuanceAttribute = {
	placeholder: string;
	label: string;
	type: AttributeType;
	/** must have a value in every row to issue */
	isRequired: boolean;
};

export const RECIPIENT_NAME = "[recipient.name]";
export const RECIPIENT_EMAIL = "[recipient.email]";
export const EXPIRES_ON = "[certificate.expires_on]";

/** Built-in placeholders the server fills in; never collected per row. */
export const GENERATED_PLACEHOLDERS = [
	"[certificate.uuid]",
	"[certificate.issued_on]",
	"[certificate.verification_url]",
	"[issuer.name]",
	"[issuer.support_email]",
	"[certificate_template.name]",
	"[certificate_template.description]",
] as const;

const PLACEHOLDER = /\[[a-z_]+\.[a-z0-9_]+\]/g;

type DocumentLike = {
	customAttributes: {
		placeholder: string;
		label: string;
		type: AttributeType;
		scope: "certificate" | "fixed";
	}[];
	elements: ({ kind: "text"; text: string } | { kind: "qr"; value: string } | { kind: "image" })[];
};

/** Placeholders written anywhere in the design's text and QR values. */
export function usedPlaceholders(document: DocumentLike): Set<string> {
	const used = new Set<string>();
	for (const element of document.elements) {
		const text =
			element.kind === "text" ? element.text : element.kind === "qr" ? element.value : "";
		for (const match of text.matchAll(PLACEHOLDER)) used.add(match[0]);
	}
	return used;
}

/**
 * Attributes a column can be mapped to: recipient name and email (required), expiry date, and
 * the design's custom attributes (required when the design shows them and they vary per certificate).
 */
export function issuanceAttributes(document: DocumentLike): IssuanceAttribute[] {
	const used = usedPlaceholders(document);
	return [
		{ placeholder: RECIPIENT_NAME, label: "Recipient Name", type: "text", isRequired: true },
		{ placeholder: RECIPIENT_EMAIL, label: "Recipient Email", type: "email", isRequired: true },
		{ placeholder: EXPIRES_ON, label: "Expiry Date", type: "date", isRequired: false },
		...document.customAttributes.map((a) => ({
			placeholder: a.placeholder,
			label: a.label,
			type: a.type,
			isRequired: a.scope === "certificate" && used.has(a.placeholder),
		})),
	];
}

/** Columns a new issuance starts with: the required attributes plus any others the design shows. */
export function initialColumns(document: DocumentLike): IssuanceAttribute[] {
	const used = usedPlaceholders(document);
	return issuanceAttributes(document).filter((a) => a.isRequired || used.has(a.placeholder));
}
