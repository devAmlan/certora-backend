import { afterEach, beforeEach, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { app } from "@/app";
import { db } from "@/drizzle/db";
import { galleryTemplate } from "@/drizzle/schema";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { upsertBySlug } from "@/repositories/gallery";
import { invalidateGalleryCache } from "../cache";
import {
	GalleryCategoryListResponseSchema,
	GalleryTemplateSchema,
	PaginatedGalleryTemplateResponseSchema,
} from "../schema";

const users: string[] = [];
const slugs: string[] = [];

const document = {
	schemaVersion: 1,
	page: { size: "a4", orientation: "portrait" },
	customAttributes: [],
	elements: [
		{
			id: "title",
			kind: "text",
			x: 80,
			y: 100,
			width: 634,
			rotation: 0,
			isLocked: false,
			text: "Fixture",
			fontSize: 40,
			fontWeight: 700,
			fontFamily: "serif",
			isUppercase: false,
			isItalic: false,
			letterSpacing: 0,
			color: "#111827",
		},
	],
};

/** A portrait "achievement" fixture; real seeded templates may exist alongside it. */
async function createFixture(overrides: { sortOrder?: number } = {}) {
	const slug = `test-${randomUUID()}`;
	slugs.push(slug);
	return upsertBySlug({
		slug,
		name: `Fixture ${slug}`,
		category: "achievement",
		orientation: "portrait",
		document,
		sortOrder: overrides.sortOrder ?? -1000,
	});
}

beforeEach(async () => {
	await invalidateGalleryCache();
});

afterEach(async () => {
	if (slugs.length > 0) {
		await db.delete(galleryTemplate).where(inArray(galleryTemplate.slug, slugs.splice(0)));
	}
	await invalidateGalleryCache();
	await Promise.all(users.splice(0).map(deleteTestUser));
});

async function signIn() {
	const { cookie, email } = await getAuthCookie(app);
	users.push(email);
	return cookie;
}

test("lists the categories in display order", async () => {
	const cookie = await signIn();

	const res = await app.request("/v1/gallery/categories", { headers: { Cookie: cookie } });

	expect(res.status).toBe(200);
	const body = GalleryCategoryListResponseSchema.parse(await res.json());
	expect(body.data.map((c) => c.id)).toEqual([
		"course",
		"cpd",
		"completion",
		"participation",
		"webinar",
		"training",
		"recognition",
		"achievement",
	]);
});

test("lists templates with documents, filtered by category and orientation", async () => {
	const cookie = await signIn();
	const fixture = await createFixture();

	const res = await app.request("/v1/gallery/templates?category=achievement&orientation=portrait", {
		headers: { Cookie: cookie },
	});

	expect(res.status).toBe(200);
	const body = PaginatedGalleryTemplateResponseSchema.parse(await res.json());
	expect(body.data.every((t) => t.category === "achievement" && t.orientation === "portrait")).toBe(
		true,
	);
	// lowest sortOrder comes first
	expect(body.data[0]?.id).toBe(fixture.id);
	expect(body.data[0]?.document.elements[0]?.id).toBe("title");

	const landscape = await app.request(
		"/v1/gallery/templates?category=achievement&orientation=landscape",
		{
			headers: { Cookie: cookie },
		},
	);
	const landscapeBody = PaginatedGalleryTemplateResponseSchema.parse(await landscape.json());
	expect(landscapeBody.data.some((t) => t.id === fixture.id)).toBe(false);
});

test("pages are stable and the total covers every page", async () => {
	const cookie = await signIn();
	const first = await createFixture({ sortOrder: -2000 });
	const second = await createFixture({ sortOrder: -1999 });
	const get = async (query: string) =>
		PaginatedGalleryTemplateResponseSchema.parse(
			await (
				await app.request(`/v1/gallery/templates${query}`, { headers: { Cookie: cookie } })
			).json(),
		);

	const page1 = await get("?limit=1&offset=0");
	const page2 = await get("?limit=1&offset=1");

	expect(page1.data.map((t) => t.id)).toEqual([first.id]);
	expect(page2.data.map((t) => t.id)).toEqual([second.id]);
	expect(page1.pagination.total).toBe(page2.pagination.total);
	expect(page1.pagination.total).toBeGreaterThanOrEqual(2);
});

test("serves the list from cache on the second request", async () => {
	const cookie = await signIn();
	await createFixture();
	const request = () =>
		app.request("/v1/gallery/templates?orientation=portrait", { headers: { Cookie: cookie } });

	expect((await request()).headers.get("X-Cache-Status")).toBe("MISS");
	expect((await request()).headers.get("X-Cache-Status")).toBe("HIT");
});

test("gets one template, and 404s once it is archived", async () => {
	const cookie = await signIn();
	const fixture = await createFixture();

	const res = await app.request(`/v1/gallery/templates/${fixture.id}`, {
		headers: { Cookie: cookie },
	});
	expect(res.status).toBe(200);
	expect(GalleryTemplateSchema.parse(await res.json()).name).toBe(fixture.name);

	await db
		.update(galleryTemplate)
		.set({ isArchived: true })
		.where(inArray(galleryTemplate.id, [fixture.id]));
	const archived = await app.request(`/v1/gallery/templates/${fixture.id}`, {
		headers: { Cookie: cookie },
	});
	expect(archived.status).toBe(404);
	expect(ErrorSchema.safeParse(await archived.json()).success).toBe(true);
});

test("returns 400 for bad filters and 401 when signed out", async () => {
	const cookie = await signIn();

	expect(
		(await app.request("/v1/gallery/templates?category=poster", { headers: { Cookie: cookie } }))
			.status,
	).toBe(400);
	expect(
		(await app.request("/v1/gallery/templates/not-a-uuid", { headers: { Cookie: cookie } })).status,
	).toBe(400);
	expect((await app.request("/v1/gallery/templates")).status).toBe(401);
	expect((await app.request("/v1/gallery/categories")).status).toBe(401);
});
