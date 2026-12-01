import { z } from "@hono/zod-openapi";

const MonthSchema = z
	.object({
		periodStart: z.iso
			.date()
			.openapi({ description: "First day of the month (UTC)", example: "2026-11-01" }),
		issued: z
			.number()
			.int()
			.openapi({ description: "Certificates issued that month", example: 10 }),
		downloaded: z.number().int().openapi({
			description: "Certificates recipients downloaded that month (each once)",
			example: 3,
		}),
	})
	.openapi("DashboardMonth");

export const DashboardStatsSchema = z
	.object({
		from: z.iso.date().openapi({
			description: "Window start: the month 11 months ago (UTC)",
			example: "2026-01-01",
		}),
		to: z.iso.date().openapi({ description: "Window end: today (UTC)", example: "2026-12-01" }),
		issued: z
			.number()
			.int()
			.openapi({ description: "Certificates issued in the window", example: 10 }),
		downloaded: z.number().int().openapi({
			description: "Certificates recipients downloaded in the window, each counted once",
			example: 3,
		}),
		months: MonthSchema.array().openapi({
			description: "12 months, oldest first, empty months included",
		}),
	})
	.openapi("DashboardStats");
