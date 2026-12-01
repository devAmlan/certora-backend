import type { WorkspaceRole } from "./roles";

/** Every RBAC resource and the actions that exist on it. Add new resources/actions here first. */
export const RESOURCE_ACTIONS = {
	workspace: ["view", "edit"],
} as const;

export type Resource = keyof typeof RESOURCE_ACTIONS;
export type Action<R extends Resource> = (typeof RESOURCE_ACTIONS)[R][number];

type RolePermissions = { [R in Resource]?: readonly Action<R>[] };

/** Static permission matrix: role → resource → allowed actions. Anything not listed is denied. */
export const PERMISSIONS: Record<WorkspaceRole, RolePermissions> = {
	owner: {
		workspace: ["view", "edit"],
	},
	admin: {
		workspace: ["view", "edit"],
	},
	member: {
		workspace: ["view"],
	},
};

/** Whether `role` may perform `action` on `resource` according to {@link PERMISSIONS}. */
export function can<R extends Resource>(
	role: WorkspaceRole,
	resource: R,
	action: Action<R>,
): boolean {
	const allowed = PERMISSIONS[role][resource] as readonly Action<R>[] | undefined;
	return allowed?.includes(action) ?? false;
}
