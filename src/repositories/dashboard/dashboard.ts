import { sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import type { DBOrTX } from "@/libs/types/db-types";

export type DashboardMonth = { periodStart: string; issued: number; downloaded: number };

/**
 * Per calendar month (UTC) from `from` (a month start) through the current month: certificates
 * issued (`issued_at` in the month; pending or rejected ones aren't issued) and certificates
 * downloaded by recipients (each certificate once per month). Months without activity are zero.
 */
export async function monthlyActivity(
	workspaceId: string,
	from: string,
	tx: DBOrTX = db,
): Promise<DashboardMonth[]> {
	const result = await tx.execute<{ period_start: string; issued: number; downloaded: number }>(sql`
		WITH months AS (
			SELECT generate_series(
				${from}::date,
				date_trunc('month', NOW() AT TIME ZONE 'UTC')::date,
				interval '1 month'
			)::date AS period_start
		),
		issued AS (
			SELECT date_trunc('month', issued_at AT TIME ZONE 'UTC')::date AS period_start, COUNT(*)::int AS n
			FROM certificate
			WHERE workspace_id = ${workspaceId} AND issued_at IS NOT NULL
				AND issued_at >= ${from}::date
			GROUP BY 1
		),
		downloaded AS (
			SELECT date_trunc('month', created_at AT TIME ZONE 'UTC')::date AS period_start,
				COUNT(DISTINCT certificate_id)::int AS n
			FROM certificate_event
			WHERE workspace_id = ${workspaceId} AND type = 'downloaded' AND created_at >= ${from}::date
			GROUP BY 1
		)
		SELECT to_char(m.period_start, 'YYYY-MM-DD') AS period_start,
			COALESCE(i.n, 0) AS issued,
			COALESCE(d.n, 0) AS downloaded
		FROM months m
		LEFT JOIN issued i ON i.period_start = m.period_start
		LEFT JOIN downloaded d ON d.period_start = m.period_start
		ORDER BY m.period_start
	`);
	return result.rows.map((row) => ({
		periodStart: row.period_start,
		issued: Number(row.issued),
		downloaded: Number(row.downloaded),
	}));
}

/** Certificates downloaded by recipients since `from`, each counted once however often. */
export async function countDownloadedSince(
	workspaceId: string,
	from: string,
	tx: DBOrTX = db,
): Promise<number> {
	const result = await tx.execute<{ n: number }>(sql`
		SELECT COUNT(DISTINCT certificate_id)::int AS n
		FROM certificate_event
		WHERE workspace_id = ${workspaceId} AND type = 'downloaded' AND created_at >= ${from}::date
	`);
	return Number(result.rows[0]?.n ?? 0);
}
