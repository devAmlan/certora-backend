import { app } from "@/app";
import { getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { createTemplate } from "@/routes/v1/certificate-templates/test/helpers";
import { createDesign } from "@/routes/v1/designs/test/helpers";
import { IssuanceResponseSchema, IssuanceRowSchema } from "../schema";

export function api(
	cookie: string,
	method: string,
	path: string,
	body?: unknown,
	headers: Record<string, string> = {},
) {
	return app.request(`/v1${path}`, {
		method,
		headers: {
			Cookie: cookie,
			...(body === undefined ? {} : { "Content-Type": "application/json" }),
			...headers,
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

/** A fresh user with a design (optionally with extra document fields) and a template using it. */
export async function setup(designOverrides: Record<string, unknown> = {}) {
	const { cookie, email } = await getAuthCookie(app);
	const design = await createDesign(cookie, designOverrides);
	const template = await createTemplate(cookie, { name: "Issuance test", designIds: [design.id] });
	return { cookie, email, design, template };
}

export async function startDraft(cookie: string, certificateTemplateId: string) {
	const res = await api(cookie, "POST", "/issuances", {
		certificateTemplateId,
		method: "manual",
		hasConsent: true,
	});
	if (res.status !== 201) throw new Error(`startDraft failed: ${res.status} ${await res.text()}`);
	return IssuanceResponseSchema.parse(await res.json());
}

/** Adds rows given as [name, email] pairs (name/email columns are the first two). */
export async function addPeople(
	cookie: string,
	issuance: { id: string; columns: { id: string }[] },
	people: [string, string][],
) {
	const [name, email] = issuance.columns;
	if (!name || !email) throw new Error("issuance has no name/email columns");
	const res = await api(cookie, "POST", `/issuances/${issuance.id}/rows`, {
		rows: people.map(([n, e]) => ({ values: { [name.id]: n, [email.id]: e } })),
	});
	if (res.status !== 201) throw new Error(`addPeople failed: ${res.status} ${await res.text()}`);
	return IssuanceRowSchema.array().parse((await res.json()).data);
}

/** Polls the job until it finishes. */
export async function waitForJob(cookie: string, issuanceId: string) {
	for (let i = 0; i < 75; i++) {
		const job = await (await api(cookie, "GET", `/issuances/${issuanceId}/job`)).json();
		if (job.status === "succeeded" || job.status === "failed") return job;
		await Bun.sleep(200);
	}
	throw new Error("job did not finish");
}
