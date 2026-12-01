import { EXPIRES_ON, type IssuanceAttribute, RECIPIENT_EMAIL, RECIPIENT_NAME } from "./attributes";

export type RowError = { attribute: string; message: string };

const MAX_NAME_LENGTH = 200;
const MAX_TEXT_LENGTH = 500;
const MAX_EMAIL_LENGTH = 254;
// pragmatic check; the address is only ever used to identify the recipient
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
	if (!ISO_DATE.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today as `YYYY-MM-DD` in UTC. */
export function todayIso(): string {
	return new Date().toISOString().slice(0, 10);
}

/**
 * Validates one row's values (keyed by attribute). `issueDate` is the planned issue date: expiry
 * must be after it. Duplicate emails are checked across rows separately.
 */
export function validateRow(
	values: Readonly<Record<string, string>>,
	attributes: readonly IssuanceAttribute[],
	issueDate: string,
): RowError[] {
	const errors: RowError[] = [];
	for (const attribute of attributes) {
		const value = (values[attribute.placeholder] ?? "").trim();
		const add = (message: string) => errors.push({ attribute: attribute.placeholder, message });
		if (value === "") {
			if (attribute.isRequired) add(`${attribute.label} is required`);
			continue;
		}
		if (attribute.placeholder === RECIPIENT_NAME && value.length > MAX_NAME_LENGTH) {
			add(`Use at most ${MAX_NAME_LENGTH} characters`);
		} else if (attribute.type === "email") {
			if (value.length > MAX_EMAIL_LENGTH || !EMAIL.test(value)) add("Enter a valid email");
		} else if (attribute.type === "date") {
			if (!isIsoDate(value)) add("Use a date like 2026-12-31");
			else if (attribute.placeholder === EXPIRES_ON && value <= issueDate)
				add("Must be after the issue date");
		} else if (value.length > MAX_TEXT_LENGTH) {
			add(`Use at most ${MAX_TEXT_LENGTH} characters`);
		}
	}
	return errors;
}

export const DUPLICATE_EMAIL_MESSAGE = "This email appears more than once in this issuance";

/** Adds a duplicate-email error to every row whose (case-insensitive) email repeats. */
export function withDuplicateEmailErrors<
	T extends { email: string | undefined; errors: RowError[] },
>(rows: T[]): T[] {
	const counts = new Map<string, number>();
	for (const row of rows) {
		const email = row.email?.trim().toLowerCase();
		if (email) counts.set(email, (counts.get(email) ?? 0) + 1);
	}
	return rows.map((row) => {
		const email = row.email?.trim().toLowerCase();
		return email && (counts.get(email) ?? 0) > 1
			? {
					...row,
					errors: [...row.errors, { attribute: RECIPIENT_EMAIL, message: DUPLICATE_EMAIL_MESSAGE }],
				}
			: row;
	});
}
