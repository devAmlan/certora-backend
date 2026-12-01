/** Postgres `unique_violation`. */
const UNIQUE_VIOLATION = "23505";

function pgCode(err: unknown): string | undefined {
	if (typeof err !== "object" || err === null) return undefined;
	if ("code" in err && typeof err.code === "string") return err.code;
	// drizzle wraps driver errors and keeps the original as `cause`
	return "cause" in err ? pgCode(err.cause) : undefined;
}

/** Whether an error (possibly wrapped by drizzle) is a unique-constraint violation. */
export function isUniqueViolation(err: unknown): boolean {
	return pgCode(err) === UNIQUE_VIOLATION;
}
