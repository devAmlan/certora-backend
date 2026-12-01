import { afterEach, expect, test } from "bun:test";
import { app } from "@/app";
import { ErrorSchema } from "@/libs/errors/errorResponses";
import { deleteTestUser, getAuthCookie } from "@/libs/utils/cookie-bun-test";
import { DesignResponseSchema } from "../schema";
import { joinWorkspace, request, sampleDocument } from "./helpers";

const created: string[] = [];

afterEach(async () => {
	await Promise.all(created.splice(0).map(deleteTestUser));
});

test("creates a design and returns it with its document", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await request(cookie, "POST", "", {
		name: "  Course certificate ",
		kind: "certificate",
		document: sampleDocument,
	});

	expect(res.status).toBe(201);
	const parsed = DesignResponseSchema.safeParse(await res.json());
	expect(parsed.success).toBe(true);
	if (!parsed.success) return;
	expect(parsed.data.name).toBe("Course certificate");
	expect(parsed.data.isPrivate).toBe(false);
	expect(parsed.data.usedInTemplateCount).toBe(0);
	expect(parsed.data.document.elements).toHaveLength(3);
	expect(parsed.data.document.elements[0]?.rotation).toBe(0);
	expect(parsed.data.document.customAttributes).toEqual([]);
});

test("a plain member can create designs", async () => {
	const owner = await getAuthCookie(app);
	created.push(owner.email);
	const member = await joinWorkspace(owner.cookie, "member");
	created.push(member.email);

	const res = await request(member.cookie, "POST", "", {
		name: "Member design",
		kind: "badge",
		document: sampleDocument,
	});

	expect(res.status).toBe(201);
});

test("returns 400 for an invalid document", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);
	const duplicateIds = {
		...sampleDocument,
		elements: [
			sampleDocument.elements[0],
			{ ...sampleDocument.elements[1], id: "title", color: "red" },
		],
	};

	const res = await request(cookie, "POST", "", {
		name: "Bad",
		kind: "certificate",
		document: duplicateIds,
	});

	expect(res.status).toBe(400);
	const body = await res.json();
	expect(ErrorSchema.safeParse(body).success).toBe(true);
	expect(body.code).toBe("BAD_REQUEST");
});

test("returns 400 when the body is missing", async () => {
	const { cookie, email } = await getAuthCookie(app);
	created.push(email);

	const res = await request(cookie, "POST", "");

	expect(res.status).toBe(400);
});

test("returns 401 when not signed in", async () => {
	const res = await request("", "POST", "", {
		name: "X",
		kind: "certificate",
		document: sampleDocument,
	});

	expect(res.status).toBe(401);
});
