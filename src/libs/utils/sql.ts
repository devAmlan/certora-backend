import { type AnyColumn, getTableName, type SQL, sql, type Table } from "drizzle-orm";

/**
 * `"table"."column"` for use inside raw subqueries. Drizzle leaves columns unqualified in
 * single-table selects, which makes correlated subqueries match the wrong table's column.
 */
export function qualified(table: Table, column: AnyColumn): SQL {
	return sql`${sql.identifier(getTableName(table))}.${sql.identifier(column.name)}`;
}
