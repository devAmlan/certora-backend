import { db } from "@/drizzle/db";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import type { DBOrTX } from "@/libs/types/db-types";
import { isUniqueViolation } from "@/libs/utils/db-errors";
import {
	type CertificateTemplate,
	type CertificateTemplateFormat,
	type CertificateTemplateLevel,
	type CertificateTemplateType,
	create,
	type DurationUnit,
	findById,
	findDesignsForTemplates,
	isNameTaken,
	replaceDesigns,
	updateIfExists,
} from "@/repositories/certificate-template";
import { type DesignViewer, findAttachable } from "@/repositories/design";

const MAX_NAME_LENGTH = 120;
const MAX_COPY_SUFFIX = 50;

export type TemplateDetails = {
	name: string;
	description?: string | null;
	type?: CertificateTemplateType | null;
	level?: CertificateTemplateLevel | null;
	format?: CertificateTemplateFormat | null;
	duration?: { value: number; unit: DurationUnit } | null;
	skills?: string[];
};

export type TemplateInput = TemplateDetails & { designIds: string[] };
export type TemplatePatch = Partial<TemplateInput>;

function nameTaken(name: string): OpenStatusApiError {
	return new OpenStatusApiError({
		code: "CONFLICT",
		message: `A certificate template named “${name}” already exists in this workspace`,
	});
}

/** Maps API details to columns; `undefined` fields are left unchanged on update. */
function toColumns(details: Partial<TemplateDetails>) {
	return {
		name: details.name,
		description: details.description,
		type: details.type,
		level: details.level,
		format: details.format,
		durationValue: details.duration === undefined ? undefined : (details.duration?.value ?? null),
		durationUnit: details.duration === undefined ? undefined : (details.duration?.unit ?? null),
		skills: details.skills,
	};
}

/**
 * Checks designs can be attached: each must exist in the workspace, be visible to the caller and
 * be public. Returns the ids de-duplicated, in the given order.
 */
async function attachableDesignIds(
	designIds: string[],
	viewer: DesignViewer,
	tx: DBOrTX,
): Promise<string[]> {
	const ids = [...new Set(designIds)];
	const found = new Map((await findAttachable(ids, viewer, tx)).map((d) => [d.id, d]));
	const missing = ids.find((id) => !found.has(id));
	if (missing) {
		throw new OpenStatusApiError({ code: "NOT_FOUND", message: `Design not found: ${missing}` });
	}
	const privateDesign = ids.map((id) => found.get(id)).find((d) => d?.isPrivate);
	if (privateDesign) {
		throw new OpenStatusApiError({
			code: "CONFLICT",
			message: `“${privateDesign.name}” is private. Make it public before attaching it to a certificate template.`,
		});
	}
	return ids;
}

/** Runs `work` in a transaction, turning a name unique-index race into a 409. */
async function inTransaction<T>(
	name: string | undefined,
	work: (tx: DBOrTX) => Promise<T>,
): Promise<T> {
	try {
		return await db.transaction(work);
	} catch (err) {
		if (isUniqueViolation(err)) throw nameTaken(name ?? "this name");
		throw err;
	}
}

/** Creates a template with its designs in one transaction. */
export async function createTemplate(
	viewer: DesignViewer,
	input: TemplateInput,
): Promise<CertificateTemplate> {
	return inTransaction(input.name, async (tx) => {
		const designIds = await attachableDesignIds(input.designIds, viewer, tx);
		if (await isNameTaken(viewer.workspaceId, input.name, undefined, tx))
			throw nameTaken(input.name);
		const template = await create(
			{
				workspaceId: viewer.workspaceId,
				createdById: viewer.userId,
				...toColumns(input),
				name: input.name,
			},
			tx,
		);
		await replaceDesigns(template.id, designIds, tx);
		return template;
	});
}

/** Updates the provided fields (and replaces designs when `designIds` is given); `null` if missing. */
export async function updateTemplate(
	id: string,
	viewer: DesignViewer,
	patch: TemplatePatch,
): Promise<CertificateTemplate | null> {
	return inTransaction(patch.name, async (tx) => {
		if (!(await findById(id, viewer.workspaceId, tx))) return null;
		if (patch.name !== undefined && (await isNameTaken(viewer.workspaceId, patch.name, id, tx))) {
			throw nameTaken(patch.name);
		}
		if (patch.designIds !== undefined) {
			await replaceDesigns(id, await attachableDesignIds(patch.designIds, viewer, tx), tx);
		}
		return updateIfExists(id, viewer.workspaceId, toColumns(patch), tx);
	});
}

/** "Copy of X", then "Copy of X (2)", … — the first name not used in the workspace. */
async function availableCopyName(
	workspaceId: string,
	original: string,
	tx: DBOrTX,
): Promise<string> {
	const base = `Copy of ${original}`;
	for (let n = 1; n <= MAX_COPY_SUFFIX; n++) {
		const suffix = n === 1 ? "" : ` (${n})`;
		const candidate = `${base.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
		if (!(await isNameTaken(workspaceId, candidate, undefined, tx))) return candidate;
	}
	throw nameTaken(base);
}

/** Copies a template (details and designs) under a new name; `null` if the original is missing. */
export async function copyTemplate(
	id: string,
	viewer: DesignViewer,
	name?: string,
): Promise<CertificateTemplate | null> {
	return inTransaction(name, async (tx) => {
		const original = await findById(id, viewer.workspaceId, tx);
		if (!original) return null;
		const copyName = name ?? (await availableCopyName(viewer.workspaceId, original.name, tx));
		if (name !== undefined && (await isNameTaken(viewer.workspaceId, name, undefined, tx)))
			throw nameTaken(name);

		const copy = await create(
			{
				workspaceId: viewer.workspaceId,
				createdById: viewer.userId,
				name: copyName,
				description: original.description,
				type: original.type,
				level: original.level,
				format: original.format,
				durationValue: original.durationValue,
				durationUnit: original.durationUnit,
				skills: original.skills,
			},
			tx,
		);
		const designs = (await findDesignsForTemplates([original.id], tx)).get(original.id) ?? [];
		await replaceDesigns(
			copy.id,
			designs.map((d) => d.id),
			tx,
		);
		return copy;
	});
}
