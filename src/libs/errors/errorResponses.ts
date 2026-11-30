import { z } from "@hono/zod-openapi";
import { ERROR_CODES } from "./error-code";

export const ErrorSchema = z
	.object({
		code: z.enum(ERROR_CODES).openapi({ description: "Error code", example: "NOT_FOUND" }),
		message: z
			.string()
			.openapi({ description: "Human-readable message", example: "Resource not found" }),
		docs: z.string().openapi({
			description: "Link to documentation for this error code",
			example: "https://docs.certora.app/errors/code/NOT_FOUND",
		}),
		requestId: z.string().openapi({
			description: "Request id, also sent in the X-Request-Id header",
			example: "2b1f6c0e-8a4d-4c55-9f0a-3e7d2a1b9c44",
		}),
	})
	.openapi("Error");

const errorContent = { "application/json": { schema: ErrorSchema } };

export const openApiErrorResponses = {
	400: { description: "Invalid request", content: errorContent },
	401: { description: "Not signed in", content: errorContent },
	403: { description: "Not permitted", content: errorContent },
	404: { description: "Not found", content: errorContent },
	409: { description: "Conflict", content: errorContent },
	422: { description: "Unprocessable", content: errorContent },
	429: { description: "Too many requests", content: errorContent },
	500: { description: "Internal server error", content: errorContent },
};
