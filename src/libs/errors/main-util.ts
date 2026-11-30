import { trace } from "@opentelemetry/api";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { codeToStatus, type ErrorCode, statusToCode } from "./error-code";

const ERROR_DOCS_BASE_URL =
	process.env.ERROR_DOCS_BASE_URL ?? "https://docs.certora.app/errors/code";

export type ErrorBody = {
	code: ErrorCode;
	message: string;
	docs: string;
	requestId: string;
};

/** Expected API failure. Thrown from handlers and converted to the standard error JSON by `handleError`. */
export class OpenStatusApiError extends Error {
	readonly code: ErrorCode;
	readonly status: ReturnType<typeof codeToStatus>;

	constructor({ code, message }: { code: ErrorCode; message: string }) {
		super(message);
		this.name = "OpenStatusApiError";
		this.code = code;
		this.status = codeToStatus(code);
	}
}

function buildErrorBody(c: Context, code: ErrorCode, message: string): ErrorBody {
	return {
		code,
		message,
		docs: `${ERROR_DOCS_BASE_URL}/${code}`,
		requestId: c.get("requestId") ?? "",
	};
}

function formatZodError(error: ZodError): string {
	return error.issues
		.map((issue) => {
			const path = issue.path.join(".");
			return path ? `${path}: ${issue.message}` : issue.message;
		})
		.join("; ");
}

/** `app.onError` handler: logs, records on the active span, and returns the standard error JSON. */
export function handleError(err: Error, c: Context): Response {
	const requestId = c.get("requestId") ?? "";
	console.error(`[${requestId}] Error:`, {
		message: err.message,
		stack: err.stack,
		name: err.name,
	});
	trace.getActiveSpan()?.recordException(err);

	if (err instanceof OpenStatusApiError) {
		return c.json(buildErrorBody(c, err.code, err.message), err.status);
	}

	if (err instanceof ZodError) {
		return c.json(buildErrorBody(c, "BAD_REQUEST", formatZodError(err)), 400);
	}

	if (err instanceof HTTPException) {
		const code = statusToCode(err.status);
		const status = codeToStatus(code);
		const message =
			status >= 500 && process.env.NODE_ENV === "production"
				? "Internal server error"
				: err.message;
		return c.json(buildErrorBody(c, code, message), status);
	}

	const message = process.env.NODE_ENV === "production" ? "Internal server error" : err.message;
	return c.json(buildErrorBody(c, "INTERNAL_SERVER_ERROR", message), 500);
}

/** `defaultHook` for OpenAPIHono: turns failed request validation into a 400 BAD_REQUEST. */
export function handleZodError(
	result: { success: true } | { success: false; error: ZodError },
	c: Context,
): Response | undefined {
	if (!result.success) {
		return c.json(buildErrorBody(c, "BAD_REQUEST", formatZodError(result.error)), 400);
	}
	return undefined;
}
