import { Redis } from "ioredis";

const REDIS_HOST = process.env.REDIS_HOST ?? "127.0.0.1";
const REDIS_PORT = Number(process.env.REDIS_PORT ?? 6379);
const REDIS_DB = Number(process.env.REDIS_DB ?? 0);
const REDIS_PASSWORD = process.env.REDIS_PASSWORD || undefined;

/** Longest wait between reconnect attempts. */
const MAX_RETRY_DELAY_MS = 5000;

/**
 * Shared Redis client. Connects lazily on the first command, so processes that never touch the
 * cache (tests, scripts, workers) never open a connection.
 */
export const redis = new Redis({
	host: REDIS_HOST,
	port: REDIS_PORT,
	db: REDIS_DB,
	password: REDIS_PASSWORD,
	lazyConnect: true,
	maxRetriesPerRequest: 3,
	retryStrategy: (attempt) => Math.min(attempt * 200, MAX_RETRY_DELAY_MS),
});

redis.on("connect", () =>
	console.log(`✅ [redis] connected to ${REDIS_HOST}:${REDIS_PORT}/${REDIS_DB}`),
);
redis.on("reconnecting", (delay: number) => console.log(`🔄 [redis] reconnecting in ${delay}ms`));
redis.on("error", (err: Error) => console.error(`❌ [redis] ${err.message}`));
