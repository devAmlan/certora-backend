import { app } from "@/app";
import { CertificateTemplateResponseSchema } from "../schema";

export function templateRequest(cookie: string, method: string, path: string, body?: unknown) {
	return app.request(`/v1/certificate-templates${path}`, {
		method,
		headers: {
			Cookie: cookie,
			...(body === undefined ? {} : { "Content-Type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

export async function createTemplate(cookie: string, body: Record<string, unknown>) {
	const res = await templateRequest(cookie, "POST", "", body);
	if (res.status !== 201)
		throw new Error(`createTemplate failed: ${res.status} ${await res.text()}`);
	return CertificateTemplateResponseSchema.parse(await res.json());
}
