import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
	throw new Error("Missing required env var: DATABASE_URL");
}

const POOL_OPTIONS: PoolConfig = {
	max: 20,
	idleTimeoutMillis: 30000,
	connectionTimeoutMillis: 2000,
	maxUses: 7500,
};

function createPool(connectionString: string, label: string): Pool {
	const pool = new Pool({ connectionString, ...POOL_OPTIONS });
	pool.on("connect", () => console.log(`✅ [db:${label}] connected`));
	pool.on("error", (err) => console.error(`❌ [db:${label}] pool error:`, err.message));
	return pool;
}

export const writePool = createPool(DATABASE_URL, "write");

const replicaUrls = (process.env.DATABASE_REPLICA_URLS ?? "")
	.split(",")
	.map((url) => url.trim())
	.filter(Boolean);
const replicas = replicaUrls.map((url, i) => drizzle(createPool(url, `replica-${i}`), { schema }));

export const dbWrite = drizzle(writePool, { schema });

let replicaIndex = 0;
/** Round-robin over read replicas; falls back to the primary when none are configured. */
export function getDbRead() {
	if (replicas.length === 0) return dbWrite;
	const replica = replicas[replicaIndex % replicas.length];
	replicaIndex++;
	return replica ?? dbWrite;
}

export const dbRead = replicas[0] ?? dbWrite;
export const db = dbWrite;
