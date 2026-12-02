import { OpenStatusApiError } from "@/libs/errors/main-util";
import { publishWorkspaceEvent } from "@/libs/events";
import {
	type Action,
	can,
	RESOURCE_ACTIONS,
	type Resource,
	TOGGLEABLE_PERMISSION_KEYS,
	TOGGLEABLE_PERMISSIONS,
	type ToggleablePermission,
	toggleableKey,
	WORKSPACE_ROLES,
	type WorkspaceRole,
} from "@/libs/rbac";
import {
	findMember,
	findMemberSettings,
	findRoleSettings,
	setMemberPermission,
	setRolePermission,
} from "@/repositories/workspace";

export type PermissionMap = Record<ToggleablePermission, boolean>;

/** The matrix default for a switchable permission. */
function matrixDefault(role: WorkspaceRole, key: ToggleablePermission): boolean {
	const { resource, action } = TOGGLEABLE_PERMISSIONS[key];
	return can(role, resource, action as Action<Resource>);
}

/** Each role's switchable permissions in a workspace: the owner's setting, else the matrix default. */
export async function rolePermissions(
	workspaceId: string,
): Promise<Record<WorkspaceRole, PermissionMap>> {
	const settings = await findRoleSettings(workspaceId);
	const entries = WORKSPACE_ROLES.map((role) => {
		const map = Object.fromEntries(
			TOGGLEABLE_PERMISSION_KEYS.map((key) => {
				if (role === "owner") return [key, true];
				const setting = settings.find((s) => s.role === role && s.permission === key);
				return [key, setting?.allowed ?? matrixDefault(role, key)];
			}),
		) as PermissionMap;
		return [role, map] as const;
	});
	return Object.fromEntries(entries) as Record<WorkspaceRole, PermissionMap>;
}

/**
 * What one person may do with the switchable permissions: their own exception, else their role's
 * setting, else the matrix default. The owner always has everything.
 */
export async function effectivePermissions(
	workspaceId: string,
	userId: string,
	role: WorkspaceRole,
): Promise<PermissionMap> {
	const [roles, own] = await Promise.all([
		rolePermissions(workspaceId),
		role === "owner" ? Promise.resolve([]) : findMemberSettings(workspaceId, userId),
	]);
	const map = { ...roles[role] };
	for (const setting of own) map[setting.permission] = setting.allowed;
	return map;
}

/** Whether this person currently has a switchable permission. */
export async function hasPermission(
	workspaceId: string,
	userId: string,
	role: WorkspaceRole,
	key: ToggleablePermission,
): Promise<boolean> {
	if (role === "owner") return true;
	return (await effectivePermissions(workspaceId, userId, role))[key];
}

/** Every permission as `"resource.action"`, e.g. `"certificate.approve"`. */
export type PermissionKey = { [R in Resource]: `${R}.${Action<R>}` }[Resource];

/**
 * Everything this person may do in the workspace, keyed `"resource.action"`: the role matrix, with
 * switchable permissions resolved like {@link hasPermission}. Mirrors `requirePermission`, so the
 * app can show exactly the actions the API will allow.
 */
export async function allPermissions(
	workspaceId: string,
	userId: string,
	role: WorkspaceRole,
): Promise<Record<PermissionKey, boolean>> {
	const toggles = await effectivePermissions(workspaceId, userId, role);
	const entries = (Object.keys(RESOURCE_ACTIONS) as Resource[]).flatMap((resource) =>
		(RESOURCE_ACTIONS[resource] as readonly Action<Resource>[]).map((action) => {
			const key = toggleableKey(resource, action);
			const allowed = key ? role === "owner" || toggles[key] : can(role, resource, action);
			return [`${resource}.${action}`, allowed] as const;
		}),
	);
	return Object.fromEntries(entries) as Record<PermissionKey, boolean>;
}

/** Owner-facing overview: what can be switched, each role's state, and per-person exceptions. */
export async function permissionSettings(workspaceId: string) {
	const [roles, members] = await Promise.all([
		rolePermissions(workspaceId),
		findMemberSettings(workspaceId),
	]);
	const overrides = new Map<string, Partial<PermissionMap>>();
	for (const m of members) {
		overrides.set(m.userId, { ...overrides.get(m.userId), [m.permission]: m.allowed });
	}
	return {
		permissions: TOGGLEABLE_PERMISSION_KEYS.map((key) => ({
			key,
			label: TOGGLEABLE_PERMISSIONS[key].label,
			description: TOGGLEABLE_PERMISSIONS[key].description,
		})),
		roles,
		members: [...overrides].map(([userId, values]) => ({ userId, overrides: values })),
	};
}

/** Changes a role's switchable permissions and tells open apps to refresh. */
export async function updateRolePermissions(
	workspaceId: string,
	role: Exclude<WorkspaceRole, "owner">,
	changes: Partial<PermissionMap>,
	actorId: string,
): Promise<void> {
	for (const key of TOGGLEABLE_PERMISSION_KEYS) {
		const allowed = changes[key];
		if (allowed !== undefined) await setRolePermission(workspaceId, role, key, allowed);
	}
	await publishWorkspaceEvent(workspaceId, { type: "permissions.changed", actorId });
}

/**
 * Sets or clears one person's exceptions (`null` = follow their role). The owner can't be
 * restricted, and someone outside the workspace is `NOT_FOUND`.
 */
export async function updateMemberPermissions(
	workspaceId: string,
	userId: string,
	changes: Partial<Record<ToggleablePermission, boolean | null>>,
	actorId: string,
): Promise<void> {
	const member = await findMember(workspaceId, userId);
	if (!member)
		throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Team member not found" });
	if (member.role === "owner") {
		throw new OpenStatusApiError({
			code: "BAD_REQUEST",
			message: "The owner always has every permission",
		});
	}
	for (const key of TOGGLEABLE_PERMISSION_KEYS) {
		const allowed = changes[key];
		if (allowed !== undefined) await setMemberPermission(workspaceId, userId, key, allowed);
	}
	await publishWorkspaceEvent(workspaceId, { type: "permissions.changed", actorId });
}
