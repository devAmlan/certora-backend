function publicAppUrl(): string {
	const url = process.env.PUBLIC_APP_URL;
	if (!url) throw new Error("Missing required env var: PUBLIC_APP_URL");
	return url.replace(/\/+$/, "");
}

/** The API's own public base URL (where better-auth and the API are served). */
export function publicApiUrl(): string {
	const url = process.env.BETTER_AUTH_URL;
	if (!url) throw new Error("Missing required env var: BETTER_AUTH_URL");
	return url.replace(/\/+$/, "");
}

/** The public page that verifies a certificate (also encoded in its QR code). */
export function verificationUrl(code: string): string {
	return `${publicAppUrl()}/verify/${code}`;
}

export type CertificateContext = {
	code: string;
	issueDate: string;
	expirationDate: string | null;
	issuer: { name: string; supportEmail: string | null };
	template: { name: string; description: string | null };
	/** per-recipient values keyed by attribute (name, email, expiry, custom) */
	values: Readonly<Record<string, string>>;
};

/** Every placeholder's value for one certificate: the row's values plus the built-ins the server fills. */
export function certificatePlaceholders(context: CertificateContext): Record<string, string> {
	return {
		...context.values,
		"[certificate.uuid]": context.code,
		"[certificate.issued_on]": context.issueDate,
		"[certificate.expires_on]":
			context.values["[certificate.expires_on]"] || context.expirationDate || "",
		"[certificate.verification_url]": verificationUrl(context.code),
		"[issuer.name]": context.issuer.name,
		"[issuer.support_email]": context.issuer.supportEmail ?? "",
		"[certificate_template.name]": context.template.name,
		"[certificate_template.description]": context.template.description ?? "",
	};
}
