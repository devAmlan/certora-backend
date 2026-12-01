import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { listMembers, type WorkspaceMember } from "@/repositories/workspace";
import { addTeammate, changeTeammateRole, removeTeammate } from "@/services/team-service";
import type { workspaceApi } from "./index";
import {
	AddMemberResponseSchema,
	AddMemberSchema,
	MemberIdParamSchema,
	MemberListResponseSchema,
	MemberSchema,
	PatchMemberSchema,
} from "./schema";

function toMemberResponse(member: WorkspaceMember) {
	return { ...member, joinedAt: member.joinedAt.toISOString() };
}

const listRoute = createRoute({
	method: "get",
	tags: ["workspace"],
	summary: "List team members",
	path: "/members",
	middleware: [requirePermission("member", "view")] as const,
	responses: {
		200: {
			description: "Everyone in the active workspace",
			content: { "application/json": { schema: MemberListResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

const addRoute = createRoute({
	method: "post",
	tags: ["workspace"],
	summary: "Add a teammate",
	description:
		"Owners only. Creates the teammate's account with the given password (no email is sent; share the sign-in details yourself). If the email already has an account, that account is added instead. 409: already in the workspace.",
	path: "/members",
	middleware: [requirePermission("member", "manage")] as const,
	request: {
		body: {
			description: "The teammate",
			required: true,
			content: { "application/json": { schema: AddMemberSchema } },
		},
	},
	responses: {
		201: {
			description: "The teammate was added",
			content: { "application/json": { schema: AddMemberResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

const patchRoute = createRoute({
	method: "patch",
	tags: ["workspace"],
	summary: "Change a teammate's role",
	description: "Owners only. The owner's own role can't be changed.",
	path: "/members/{userId}",
	middleware: [requirePermission("member", "manage")] as const,
	request: {
		params: MemberIdParamSchema,
		body: {
			description: "New role",
			required: true,
			content: { "application/json": { schema: PatchMemberSchema } },
		},
	},
	responses: {
		200: {
			description: "The updated member",
			content: { "application/json": { schema: MemberSchema } },
		},
		...openApiErrorResponses,
	},
});

const deleteRoute = createRoute({
	method: "delete",
	tags: ["workspace"],
	summary: "Remove a teammate",
	description:
		"Owners only. Removes them from this workspace; their account and anything they created stay.",
	path: "/members/{userId}",
	middleware: [requirePermission("member", "manage")] as const,
	request: { params: MemberIdParamSchema },
	responses: {
		204: { description: "Removed" },
		...openApiErrorResponses,
	},
});

export const registerWorkspaceMembers = (api: typeof workspaceApi) => {
	api.openapi(listRoute, async (c) => {
		const members = await listMembers(c.get("workspace").id);
		return c.json({ data: members.map(toMemberResponse) }, 200);
	});
	api.openapi(addRoute, async (c) => {
		const { member, accountCreated } = await addTeammate(
			c.get("workspace").id,
			c.req.valid("json"),
		);
		return c.json({ member: toMemberResponse(member), accountCreated }, 201);
	});
	api.openapi(patchRoute, async (c) => {
		const member = await changeTeammateRole(
			c.get("workspace").id,
			c.req.valid("param").userId,
			c.req.valid("json").role,
			c.get("user").id,
		);
		return c.json(toMemberResponse(member), 200);
	});
	api.openapi(deleteRoute, async (c) => {
		await removeTeammate(c.get("workspace").id, c.req.valid("param").userId, c.get("user").id);
		return c.body(null, 204);
	});
	return api;
};
