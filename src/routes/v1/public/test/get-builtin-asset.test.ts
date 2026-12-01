import { afterEach, beforeEach, expect, test } from "bun:test";
import { app } from "@/app";
import { redisCache } from "@/libs/cache";
import { BUILTIN_ASSET_CACHE_PREFIX } from "../get-builtin-asset";

// served from the dev assets bucket, uploaded by `pnpm seed:gallery`
const FILE = "seal-gold.svg";

async function clearCache() {
	await redisCache.deletePattern(`${BUILTIN_ASSET_CACHE_PREFIX}*`);
}

beforeEach(clearCache);
afterEach(clearCache);

test("serves a built-in SVG without signing in, then from cache", async () => {
	const first = await app.request(`/v1/public/assets/builtin/${FILE}`);

	expect(first.status).toBe(200);
	expect(first.headers.get("Content-Type")).toBe("image/svg+xml");
	expect(first.headers.get("Cache-Control")).toBe("public, max-age=86400");
	expect(first.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
	expect(first.headers.get("X-Content-Type-Options")).toBe("nosniff");
	expect(first.headers.get("X-Cache-Status")).toBe("MISS");
	const body = await first.text();
	expect(body.startsWith("<svg")).toBe(true);

	const second = await app.request(`/v1/public/assets/builtin/${FILE}`);
	expect(second.headers.get("X-Cache-Status")).toBe("HIT");
	expect(await second.text()).toBe(body);
});

test("returns 404 for an unknown asset", async () => {
	const res = await app.request("/v1/public/assets/builtin/does-not-exist.svg");

	expect(res.status).toBe(404);
	expect((await res.json()).code).toBe("NOT_FOUND");
});

test("returns 400 for names outside the built-in pattern", async () => {
	for (const file of ["Seal.svg", "seal-gold.png", "..%2Fsecret.svg", "seal_gold.svg"]) {
		expect((await app.request(`/v1/public/assets/builtin/${file}`)).status).toBe(400);
	}
});
