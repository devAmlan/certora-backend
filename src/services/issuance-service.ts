import { sql } from "drizzle-orm";
import { PLAN_CERTIFICATE_LIMITS } from "@/constants/plans";
import { db } from "@/drizzle/db";
import { redisCache } from "@/libs/cache";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { publishWorkspaceEvent } from "@/libs/events";
import {
	type IssuanceAttribute,
	initialColumns,
	issuanceAttributes,
	RECIPIENT_EMAIL,
	RECIPIENT_NAME,
} from "@/libs/issuance/attributes";
import { matchHeaders } from "@/libs/issuance/spreadsheet";
import { todayIso, validateRow, withDuplicateEmailErrors } from "@/libs/issuance/validation";
import { can } from "@/libs/rbac";
import type { WorkspaceRole } from "@/libs/rbac/roles";
import type { DBOrTX } from "@/libs/types/db-types";
import { isUniqueViolation } from "@/libs/utils/db-errors";
import { countUsedSince, insertIssued } from "@/repositories/certificate";
import {
	findDesignsForTemplates,
	findById as findTemplate,
} from "@/repositories/certificate-template";
import { findDocument } from "@/repositories/design";
import {
	addColumn as addColumnRow,
	addColumns,
	addRows as addRowsRow,
	clearColumnsAndRows,
	countRows,
	create,
	createJob,
	deleteColumn as deleteColumnRow,
	deleteDraft,
	deleteRow as deleteRowRow,
	findById,
	findByIdUnscoped,
	findJob,
	findJobByIssuance,
	findRow,
	findUnfinishedJobIds,
	type Issuance,
	type IssuanceColumn,
	type IssuanceRow,
	listAllRows,
	listColumns,
	setRowsValidation,
	update,
	updateColumn as updateColumnRow,
	updateJob,
	updateRowValues,
} from "@/repositories/issuance";
import { upsertByEmail } from "@/repositories/recipient";
import { findById as findWorkspace } from "@/repositories/workspace";
import { announceCertificateChange } from "@/services/activity-service";
import { usagePeriodStart } from "@/services/workspace-progress-service";

const LOG = "[issuance]";
const BATCH_SIZE = 100;
const CERTIFICATE_LIST_CACHE = "GET:/v1/certificates*";
const DASHBOARD_CACHE = "GET:/v1/dashboard*";

export type Scope = { workspaceId: string; userId: string };

// ---------- helpers ----------

type DesignDocument = Parameters<typeof issuanceAttributes>[0];

function conflict(message: string): OpenStatusApiError {
	return new OpenStatusApiError({ code: "CONFLICT", message });
}

function notFound(message = "Issuance not found"): OpenStatusApiError {
	return new OpenStatusApiError({ code: "NOT_FOUND", message });
}

/** The design document the issuance uses: frozen once issued, else the design's current one. */
async function designDocument(issuance: Issuance, tx: DBOrTX): Promise<DesignDocument> {
	const document =
		issuance.designSnapshot ?? (await findDocument(issuance.designId, issuance.workspaceId, tx));
	if (!document)
		throw new Error(`Design ${issuance.designId} not found for issuance ${issuance.id}`);
	// validated against DesignDocumentSchema when the design was saved
	return document as DesignDocument;
}

/** A draft issuance in the workspace, locked for the transaction; 404 / 409 otherwise. */
async function lockDraft(id: string, workspaceId: string, tx: DBOrTX): Promise<Issuance> {
	const issuance = await findById(id, workspaceId, tx, true);
	if (!issuance) throw notFound();
	if (issuance.status !== "draft")
		throw conflict("This issuance has already been issued and can no longer change");
	return issuance;
}

/** Row values (keyed by column id) as values keyed by attribute, through the current mapping. */
export function attributeValues(
	values: Readonly<Record<string, string>>,
	columns: readonly IssuanceColumn[],
): Record<string, string> {
	const result: Record<string, string> = {};
	for (const column of columns) {
		if (column.attribute) result[column.attribute] = (values[column.id] ?? "").trim();
	}
	return result;
}

/**
 * Re-validates every row against the current columns, including duplicate emails across rows. Writes only rows whose result changed.
 */
async function revalidate(issuance: Issuance, tx: DBOrTX): Promise<void> {
	const [columns, rows, document] = await Promise.all([
		listColumns(issuance.id, tx),
		listAllRows(issuance.id, tx),
		designDocument(issuance, tx),
	]);
	const mapped = new Set(columns.map((c) => c.attribute).filter((a) => a !== null));
	// an unmapped optional attribute is simply not collected
	const attributes = issuanceAttributes(document).filter(
		(a) => a.isRequired || mapped.has(a.placeholder),
	);
	const checked = withDuplicateEmailErrors(
		rows.map((row) => {
			const values = attributeValues(row.values, columns);
			return {
				row,
				email: values[RECIPIENT_EMAIL],
				errors: validateRow(values, attributes),
			};
		}),
	);
	const changed = checked.filter(
		({ row, errors }) =>
			JSON.stringify(errors) !== JSON.stringify(row.errors) ||
			row.isValid !== (errors.length === 0),
	);
	await setRowsValidation(
		changed.map(({ row, errors }) => ({ id: row.id, errors })),
		tx,
	);
}

async function invalidateCertificateCaches(): Promise<void> {
	try {
		await Promise.all([
			redisCache.deletePattern(CERTIFICATE_LIST_CACHE),
			redisCache.deletePattern(DASHBOARD_CACHE),
		]);
	} catch (err) {
		console.error(`❌ ${LOG} cache invalidation failed:`, err instanceof Error ? err.message : err);
	}
}

// ---------- draft ----------

export type CreateDraftInput = {
	certificateTemplateId: string;
	designId?: string;
	method: Issuance["method"];
	hasConsent: true;
};

/**
 * The template and the design to issue with (the given one, else the first attached), with the
 * design's document. Throws when the template or design is missing or not attached.
 */
async function resolveDesign(
	workspaceId: string,
	certificateTemplateId: string,
	requestedDesignId: string | undefined,
	tx: DBOrTX,
) {
	const template = await findTemplate(certificateTemplateId, workspaceId, tx);
	if (!template) throw notFound("Certificate template not found");
	const designs = (await findDesignsForTemplates([template.id], tx)).get(template.id) ?? [];
	const designId = requestedDesignId ?? designs[0]?.id;
	if (!designId)
		throw conflict("Attach a design to this certificate template before issuing from it");
	if (!designs.some((d) => d.id === designId)) {
		throw new OpenStatusApiError({
			code: "BAD_REQUEST",
			message: "That design is not attached to this template",
		});
	}
	const document = await findDocument(designId, workspaceId, tx);
	if (!document) throw notFound("Design not found");
	return { template, designId, document: document as DesignDocument };
}

/**
 * The columns a new issuance from this template starts with (see `initialColumns`): what the
 * manual table shows and the spreadsheet template's headers.
 */
export async function starterColumns(
	workspaceId: string,
	certificateTemplateId: string,
	designId?: string,
): Promise<IssuanceAttribute[]> {
	const { document } = await resolveDesign(workspaceId, certificateTemplateId, designId, db);
	return initialColumns(document);
}

/** Starts a draft for a template and one of its designs, with columns for the attributes it needs. */
export async function createDraft(scope: Scope, input: CreateDraftInput): Promise<Issuance> {
	return db.transaction(async (tx) => {
		const { template, designId, document } = await resolveDesign(
			scope.workspaceId,
			input.certificateTemplateId,
			input.designId,
			tx,
		);
		return create(
			{
				workspaceId: scope.workspaceId,
				createdById: scope.userId,
				certificateTemplateId: template.id,
				designId,
				method: input.method,
				hasConsent: input.hasConsent,
			},
			initialColumns(document).map((a) => ({
				title: a.label,
				attribute: a.placeholder,
				isRequired: a.isRequired,
			})),
			tx,
		);
	});
}

export type SpreadsheetImport = { headers: string[]; rows: string[][] };

/**
 * Replaces a draft's columns and rows with a parsed spreadsheet: one column per header, mapped
 * to the attribute it names when one matches (see `matchHeaders`), else skipped. Imported columns
 * stay remappable; required attributes no header matched show up as row errors until mapped.
 */
export async function importSpreadsheet(
	id: string,
	workspaceId: string,
	data: SpreadsheetImport,
): Promise<Issuance> {
	return db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		const attributes = issuanceAttributes(await designDocument(issuance, tx));
		const mapped = matchHeaders(data.headers, attributes);
		await clearColumnsAndRows(id, tx);
		const columns = await addColumns(
			id,
			data.headers.map((header, i) => ({
				title: header.trim() || `Column ${i + 1}`,
				attribute: mapped[i] ?? null,
				isRequired: false,
			})),
			tx,
		);
		const values = data.rows
			.filter((cells) => cells.some((cell) => cell.trim() !== ""))
			.map((cells) =>
				Object.fromEntries(columns.map((column, i) => [column.id, (cells[i] ?? "").trim()])),
			);
		await addRowsRow(id, values, tx);
		await revalidate(issuance, tx);
		return issuance;
	});
}

/** Attributes a column can be mapped to, for the issuance response. */
export async function availableAttributes(issuance: Issuance): Promise<IssuanceAttribute[]> {
	return issuanceAttributes(await designDocument(issuance, db));
}

export async function discardDraft(id: string, workspaceId: string): Promise<void> {
	await db.transaction(async (tx) => {
		await lockDraft(id, workspaceId, tx);
		await deleteDraft(id, workspaceId, tx);
	});
}

// ---------- columns ----------

async function assertAttributeAvailable(
	issuance: Issuance,
	attribute: string | null,
	columns: readonly IssuanceColumn[],
	exceptColumnId: string | undefined,
	tx: DBOrTX,
): Promise<void> {
	if (attribute === null) return;
	const known = issuanceAttributes(await designDocument(issuance, tx)).some(
		(a) => a.placeholder === attribute,
	);
	if (!known)
		throw new OpenStatusApiError({
			code: "BAD_REQUEST",
			message: `Unknown attribute ${attribute}`,
		});
	if (columns.some((c) => c.attribute === attribute && c.id !== exceptColumnId)) {
		throw conflict(`${attribute} is already mapped to another column`);
	}
}

export async function addColumn(
	id: string,
	workspaceId: string,
	data: { title: string; attribute: string | null },
): Promise<IssuanceColumn> {
	return db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		await assertAttributeAvailable(
			issuance,
			data.attribute,
			await listColumns(id, tx),
			undefined,
			tx,
		);
		const column = await addColumnRow(id, data, tx);
		await revalidate(issuance, tx);
		return column;
	});
}

export async function updateColumn(
	id: string,
	workspaceId: string,
	columnId: string,
	data: { title?: string; attribute?: string | null },
): Promise<IssuanceColumn> {
	return db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		const columns = await listColumns(id, tx);
		const column = columns.find((c) => c.id === columnId);
		if (!column) throw notFound("Column not found");
		const remaps = data.attribute !== undefined && data.attribute !== column.attribute;
		if (remaps && column.isRequired)
			throw conflict(`“${column.title}” is required and always maps to ${column.attribute}`);
		if (remaps)
			await assertAttributeAvailable(issuance, data.attribute ?? null, columns, columnId, tx);
		const updated = await updateColumnRow(columnId, id, data, tx);
		if (!updated) throw notFound("Column not found");
		if (remaps) await revalidate(issuance, tx);
		return updated;
	});
}

export async function deleteColumn(
	id: string,
	workspaceId: string,
	columnId: string,
): Promise<void> {
	await db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		const column = (await listColumns(id, tx)).find((c) => c.id === columnId);
		if (!column) throw notFound("Column not found");
		if (column.isRequired) throw conflict(`“${column.title}” is required and can't be deleted`);
		await deleteColumnRow(columnId, id, tx);
		await revalidate(issuance, tx);
	});
}

// ---------- rows ----------

/** Keeps only values for existing columns. */
function cleanValues(
	values: Readonly<Record<string, string>>,
	columns: readonly IssuanceColumn[],
): Record<string, string> {
	const ids = new Set(columns.map((c) => c.id));
	return Object.fromEntries(Object.entries(values).filter(([key]) => ids.has(key)));
}

export async function addRows(
	id: string,
	workspaceId: string,
	rows: { values: Record<string, string> }[],
): Promise<IssuanceRow[]> {
	return db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		const columns = await listColumns(id, tx);
		const added = await addRowsRow(
			id,
			rows.map((row) => cleanValues(row.values, columns)),
			tx,
		);
		await revalidate(issuance, tx);
		return listAllRows(id, tx).then((all) =>
			all.filter((row) => added.some((a) => a.id === row.id)),
		);
	});
}

export async function updateRow(
	id: string,
	workspaceId: string,
	rowId: string,
	values: Record<string, string>,
): Promise<IssuanceRow> {
	return db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		const row = await findRow(rowId, id, tx);
		if (!row) throw notFound("Row not found");
		await updateRowValues(
			rowId,
			id,
			{ ...row.values, ...cleanValues(values, await listColumns(id, tx)) },
			tx,
		);
		await revalidate(issuance, tx);
		const updated = await findRow(rowId, id, tx);
		if (!updated) throw notFound("Row not found");
		return updated;
	});
}

export async function deleteRow(id: string, workspaceId: string, rowId: string): Promise<void> {
	await db.transaction(async (tx) => {
		const issuance = await lockDraft(id, workspaceId, tx);
		if (!(await deleteRowRow(rowId, id, tx))) throw notFound("Row not found");
		await revalidate(issuance, tx);
	});
}

// ---------- issue ----------

export type IssueOptions = {
	issueDate?: string;
	expirationDate?: string | null;
	sendEmail?: boolean;
};
export type IssueResult = {
	jobId: string;
	status: "queued";
	issuableRowCount: number;
	skippedRowCount: number;
	/** the certificates wait for an owner's approval instead of being issued */
	requiresApproval: boolean;
};

/** The answer for an issuance that is already issuing/issued under `key`. */
async function existingResult(issuance: Issuance): Promise<IssueResult> {
	const [job, counts] = await Promise.all([findJobByIssuance(issuance.id), countRows(issuance.id)]);
	if (!job) throw new Error(`Issuance ${issuance.id} has no job`);
	return {
		jobId: job.id,
		status: "queued",
		issuableRowCount: job.total,
		skippedRowCount: counts.total - job.total,
		requiresApproval: issuance.requiresApproval,
	};
}

/**
 * Issues a draft's valid rows in the background. Idempotent per `Idempotency-Key`: repeating the
 * key returns the original result. Refuses (422) when the plan's yearly certificate limit would be
 * exceeded. Freezes the design document so later design edits never change these certificates.
 * When the caller isn't an owner, the certificates wait for an owner's approval instead.
 */
export async function issue(
	id: string,
	workspaceId: string,
	key: string,
	options: IssueOptions,
	issuerRole: WorkspaceRole,
): Promise<IssueResult> {
	// people who can approve issue directly; everyone else waits for their approval
	const requiresApproval = !can(issuerRole, "certificate", "approve");
	const issueDate = options.issueDate ?? todayIso();
	if (options.expirationDate && options.expirationDate <= issueDate) {
		throw new OpenStatusApiError({
			code: "BAD_REQUEST",
			message: "The expiration date must be after the issue date",
		});
	}

	let result: IssueResult | undefined;
	try {
		result = await db.transaction(async (tx) => {
			const issuance = await findById(id, workspaceId, tx, true);
			if (!issuance) throw notFound();
			if (issuance.issueIdempotencyKey === key) return undefined;
			if (issuance.status !== "draft") throw conflict("This issuance has already been issued");

			await revalidate(issuance, tx);
			const counts = await countRows(id, tx);
			if (counts.valid === 0)
				throw conflict("There are no valid recipients to issue certificates to");

			const workspace = await findWorkspace(workspaceId, tx);
			const limit = workspace ? PLAN_CERTIFICATE_LIMITS[workspace.plan] : null;
			if (limit !== null) {
				const used = await countUsedSince(workspaceId, usagePeriodStart(), tx);
				if (used + counts.valid > limit) {
					throw new OpenStatusApiError({
						code: "UNPROCESSABLE_ENTITY",
						message: `This would add ${counts.valid} certificate(s), but your plan has ${Math.max(0, limit - used)} left this year.`,
					});
				}
			}

			await update(
				id,
				{
					status: "issuing",
					issueDate,
					expirationDate: options.expirationDate ?? null,
					sendEmail: options.sendEmail ?? true,
					issueIdempotencyKey: key,
					designSnapshot: await designDocument(issuance, tx),
					requiresApproval,
				},
				tx,
			);
			const job = await createJob(id, counts.valid, tx);
			return {
				jobId: job.id,
				status: "queued" as const,
				issuableRowCount: counts.valid,
				skippedRowCount: counts.total - counts.valid,
				requiresApproval,
			};
		});
	} catch (err) {
		if (isUniqueViolation(err))
			throw conflict("This Idempotency-Key was already used for another issuance");
		throw err;
	}

	if (!result) {
		const issuance = await findById(id, workspaceId);
		if (!issuance) throw notFound();
		return existingResult(issuance);
	}
	startJob(result.jobId);
	return result;
}

// ---------- runner ----------

/** Runs a job in the background of this process (phase 3 moves this onto an SQS worker). */
export function startJob(jobId: string): void {
	queueMicrotask(() => {
		runIssuanceJob(jobId).catch((err: unknown) => {
			console.error(`❌ ${LOG} job ${jobId} crashed:`, err instanceof Error ? err.message : err);
		});
	});
}

/** Certificate fields for a row, from its values (keyed by attribute). */
function certificateFields(values: Record<string, string>, issuance: Issuance) {
	return {
		name: values[RECIPIENT_NAME] ?? "",
		email: (values[RECIPIENT_EMAIL] ?? "").toLowerCase(),
		expirationDate: issuance.expirationDate,
		attributes: Object.fromEntries(
			Object.entries(values).filter(([key]) => key.startsWith("[custom.")),
		),
	};
}

/**
 * Issues a job's valid rows in batches. Each batch is one transaction under a per-workspace lock,
 * re-checks the plan limit, reuses recipients by email, and skips rows that already have a
 * certificate, so running a job twice never issues twice.
 */
export async function runIssuanceJob(jobId: string): Promise<void> {
	const job = await findJob(jobId);
	if (!job || job.status === "succeeded" || job.status === "failed") return;
	const issuance = await findByIdUnscoped(job.issuanceId);
	if (!issuance?.issueDate) return;
	const issueDate = issuance.issueDate;
	await updateJob(jobId, { status: "running", startedAt: job.startedAt ?? new Date() });
	console.log(`🔄 ${LOG} job ${jobId}: issuing ${job.total} certificate(s)`);

	try {
		const columns = await listColumns(issuance.id);
		const validRows = (await listAllRows(issuance.id)).filter((row) => row.isValid);
		const workspace = await findWorkspace(issuance.workspaceId);
		const limit = workspace ? PLAN_CERTIFICATE_LIMITS[workspace.plan] : null;
		let processed = 0;

		for (let start = 0; start < validRows.length; start += BATCH_SIZE) {
			const batch = validRows.slice(start, start + BATCH_SIZE);
			await db.transaction(async (tx) => {
				await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${issuance.workspaceId}))`);
				const fields = batch.map((row) => ({
					row,
					...certificateFields(attributeValues(row.values, columns), issuance),
				}));
				if (limit !== null) {
					const done = await tx.execute<{ issuance_row_id: string }>(
						sql`SELECT issuance_row_id FROM certificate WHERE issuance_row_id IN (${sql.join(
							batch.map((row) => sql`${row.id}`),
							sql`, `,
						)})`,
					);
					const fresh = batch.length - done.rows.length;
					const used = await countUsedSince(issuance.workspaceId, usagePeriodStart(), tx);
					if (used + fresh > limit)
						throw new Error("The plan's certificate limit for this year was reached");
				}
				const recipients = await upsertByEmail(
					issuance.workspaceId,
					fields.map((f) => ({ email: f.email, name: f.name })),
					tx,
				);
				await insertIssued(
					fields.map((f) => {
						const recipientId = recipients.get(f.email);
						if (!recipientId) throw new Error(`No recipient for row ${f.row.id}`);
						return {
							workspaceId: issuance.workspaceId,
							recipientId,
							certificateTemplateId: issuance.certificateTemplateId,
							issuanceId: issuance.id,
							issuanceRowId: f.row.id,
							designId: issuance.designId,
							name: f.name,
							attributes: f.attributes,
							issueDate,
							expirationDate: f.expirationDate,
						};
					}),
					issuance.requiresApproval,
					tx,
				);
			});
			processed += batch.length;
			await updateJob(jobId, { processed });
			// open apps refetch on these events, so drop cached lists first
			await invalidateCertificateCaches();
			await announceCertificateChange({
				workspaceId: issuance.workspaceId,
				actorId: issuance.createdById,
				type: issuance.requiresApproval ? "submitted_for_approval" : "issued",
				count: batch.length,
				issuanceId: issuance.id,
			});
			await publishProgress(issuance, "running", processed, job.total);
		}

		await updateJob(jobId, { status: "succeeded", processed, finishedAt: new Date() });
		await update(issuance.id, { status: "completed" });
		console.log(`✅ ${LOG} job ${jobId}: issued ${processed} certificate(s)`);
		await publishProgress(issuance, "succeeded", processed, job.total);
	} catch (err) {
		const message = err instanceof Error ? err.message : "Issuing failed";
		console.error(`❌ ${LOG} job ${jobId} failed:`, message);
		await updateJob(jobId, { status: "failed", errors: [message], finishedAt: new Date() });
		await update(issuance.id, { status: "failed" });
		await publishProgress(issuance, "failed", (await findJob(jobId))?.processed ?? 0, job.total);
	} finally {
		await invalidateCertificateCaches();
	}
}

function publishProgress(
	issuance: Issuance,
	status: "running" | "succeeded" | "failed",
	processed: number,
	total: number,
): Promise<void> {
	return publishWorkspaceEvent(issuance.workspaceId, {
		type: "issuance.progress",
		issuanceId: issuance.id,
		status,
		processed,
		total,
	});
}

/** Restarts jobs a previous process left queued or running. */
export async function resumeIssuanceJobs(): Promise<void> {
	const ids = await findUnfinishedJobIds();
	if (ids.length > 0) console.log(`🔄 ${LOG} resuming ${ids.length} unfinished job(s)`);
	for (const id of ids) startJob(id);
}
