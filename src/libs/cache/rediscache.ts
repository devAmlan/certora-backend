import type { Redis } from "ioredis";
import { redis } from "./redis";

/** Default TTL for cached values. */
const DEFAULT_TTL_SECONDS = 180; // 3 minutes
/** Every Redis operation gives up after this long so a slow Redis never stalls a request. */
const OPERATION_TIMEOUT_MS = 5000;
/** Keys fetched per SCAN round trip in `deletePattern`. */
const SCAN_BATCH_SIZE = 200;

type QueryValue = string | number | boolean | null | undefined | readonly (string | number)[];

function withTimeout<T>(operation: string, promise: Promise<T>): Promise<T> {
	let timer: NodeJS.Timeout | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error(`Redis ${operation} timed out after ${OPERATION_TIMEOUT_MS}ms`)),
			OPERATION_TIMEOUT_MS,
		);
	});
	return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * JSON cache on top of Redis. Every method can throw (Redis down, timeout); callers wrap calls in
 * try/catch and fall back to the database so the cache never fails a request.
 */
export class RedisCache {
	constructor(private readonly client: Redis) {}

	async get<T>(key: string): Promise<T | null> {
		const raw = await withTimeout("GET", this.client.get(key));
		return raw === null ? null : (JSON.parse(raw) as T);
	}

	async set(key: string, value: unknown, ttlSeconds: number = DEFAULT_TTL_SECONDS): Promise<void> {
		await withTimeout("SET", this.client.set(key, JSON.stringify(value), "EX", ttlSeconds));
	}

	/** Deletes every key matching a glob pattern (e.g. `GET:/v1/designs*`). Uses SCAN, not KEYS. Returns how many were deleted. */
	async deletePattern(pattern: string): Promise<number> {
		return withTimeout(
			"DELETE_PATTERN",
			(async () => {
				let cursor = "0";
				let deleted = 0;
				do {
					const [next, keys] = await this.client.scan(
						cursor,
						"MATCH",
						pattern,
						"COUNT",
						SCAN_BATCH_SIZE,
					);
					cursor = next;
					if (keys.length > 0) {
						deleted += await this.client.unlink(...keys);
					}
				} while (cursor !== "0");
				return deleted;
			})(),
		);
	}

	/**
	 * Builds a cache key like `GET:/v1/designs:{"limit":"20","workspaceId":"…"}`. Query entries
	 * are sorted and `undefined` dropped, so the same request always maps to the same key.
	 * Callers must include the tenant scope (`workspaceId`) in `query`.
	 */
	generateCacheKey(method: string, path: string, query: Record<string, QueryValue> = {}): string {
		const sorted = Object.keys(query)
			.filter((k) => query[k] !== undefined)
			.sort()
			.map((k) => [k, query[k]]);
		return `${method.toUpperCase()}:${path}:${JSON.stringify(Object.fromEntries(sorted))}`;
	}
}

export const redisCache = new RedisCache(redis);
