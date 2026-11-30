const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:3000", "http://localhost:5173"];

/** Allow-list built from CORS_ALLOWED_ORIGINS (comma-separated), with local dev defaults. */
export function getAllowedOrigins(): string[] {
	const fromEnv = (process.env.CORS_ALLOWED_ORIGINS ?? "")
		.split(",")
		.map((origin) => origin.trim())
		.filter(Boolean);
	return fromEnv.length > 0 ? fromEnv : DEFAULT_ALLOWED_ORIGINS;
}
