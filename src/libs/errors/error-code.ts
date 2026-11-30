export const ERROR_CODES = [
	"BAD_REQUEST",
	"UNAUTHORIZED",
	"PAYMENT_REQUIRED",
	"FORBIDDEN",
	"NOT_FOUND",
	"METHOD_NOT_ALLOWED",
	"CONFLICT",
	"UNPROCESSABLE_ENTITY",
	"TOO_MANY_REQUESTS",
	"INTERNAL_SERVER_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ErrorStatus = 400 | 401 | 402 | 403 | 404 | 405 | 409 | 422 | 429 | 500;

const CODE_TO_STATUS: Record<ErrorCode, ErrorStatus> = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	PAYMENT_REQUIRED: 402,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	METHOD_NOT_ALLOWED: 405,
	CONFLICT: 409,
	UNPROCESSABLE_ENTITY: 422,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_SERVER_ERROR: 500,
};

export function codeToStatus(code: ErrorCode): ErrorStatus {
	return CODE_TO_STATUS[code];
}

export function statusToCode(status: number): ErrorCode {
	const match = ERROR_CODES.find((code) => CODE_TO_STATUS[code] === status);
	if (match) return match;
	return status >= 500 ? "INTERNAL_SERVER_ERROR" : "BAD_REQUEST";
}
