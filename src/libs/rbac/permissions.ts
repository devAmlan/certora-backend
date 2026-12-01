import type { WorkspaceRole } from "./roles";

/** Every RBAC resource and the actions that exist on it. Add new resources/actions here first. */
export const RESOURCE_ACTIONS = {
	workspace: ["view", "edit"],
	/** the workspace's team; `manage`: add people, change roles, remove them */
	member: ["view", "manage"],
	/** `viewPrivate`: see other members' private designs */
	design: ["view", "viewPrivate", "create", "edit", "delete"],
	certificateTemplate: ["view", "create", "edit", "delete"],
	issuance: ["view", "create", "edit", "delete", "issue"],
	/** `approve`: approve or reject team members' certificates; `submit`: send rejected ones back for approval */
	certificate: ["view", "delete", "approve", "submit"],
} as const;

export type Resource = keyof typeof RESOURCE_ACTIONS;
export type Action<R extends Resource> = (typeof RESOURCE_ACTIONS)[R][number];

type RolePermissions = { [R in Resource]?: readonly Action<R>[] };

/** Static permission matrix: role → resource → allowed actions. Anything not listed is denied. */
export const PERMISSIONS: Record<WorkspaceRole, RolePermissions> = {
	owner: {
		workspace: ["view", "edit"],
		member: ["view", "manage"],
		design: ["view", "viewPrivate", "create", "edit", "delete"],
		certificateTemplate: ["view", "create", "edit", "delete"],
		issuance: ["view", "create", "edit", "delete", "issue"],
		certificate: ["view", "delete", "approve", "submit"],
	},
	admin: {
		workspace: ["view", "edit"],
		member: ["view"],
		design: ["view", "viewPrivate", "create", "edit", "delete"],
		certificateTemplate: ["view", "create", "edit", "delete"],
		issuance: ["view", "create", "edit", "delete", "issue"],
		certificate: ["view", "delete", "submit"],
	},
	member: {
		workspace: ["view"],
		member: ["view"],
		design: ["view", "create", "edit"],
		certificateTemplate: ["view", "create", "edit"],
		issuance: ["view", "create", "edit", "delete", "issue"],
		certificate: ["view", "submit"],
	},
	// ponytail: view-only until the designer's responsibilities are decided
	designer: {
		workspace: ["view"],
		member: ["view"],
		design: ["view"],
		certificateTemplate: ["view"],
		issuance: ["view"],
		certificate: ["view"],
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
