import type { WorkspaceRole } from "./roles";

/** Every RBAC resource and the actions that exist on it. Add new resources/actions here first. */
export const RESOURCE_ACTIONS = {
	/** `delete`: the whole workspace and everything in it */
	workspace: ["view", "edit", "delete"],
	/** the workspace's team; `manage`: add people, change roles, remove them */
	member: ["view", "manage"],
	/** `viewPrivate`: see other members' private designs */
	design: ["view", "viewPrivate", "create", "edit", "delete"],
	certificateTemplate: ["view", "create", "edit", "delete"],
	issuance: ["view", "create", "edit", "delete", "issue"],
	/**
	 * `approve`: approve or reject team members' certificates; `submit`: send rejected ones back for
	 * approval; `export`: bulk export and download files (the owner can switch it per role/person)
	 */
	certificate: ["view", "delete", "approve", "submit", "export"],
	/** people certificates were issued to; `edit`: rename, `delete`: archive with their certificates */
	recipient: ["view", "edit", "delete"],
	/** Export History: each person's own exports (`view` lists and re-downloads them) */
	export: ["view"],
	/** the dashboard's Recent Activity: what the team did, and recipient downloads */
	activity: ["view"],
} as const;

export type Resource = keyof typeof RESOURCE_ACTIONS;
export type Action<R extends Resource> = (typeof RESOURCE_ACTIONS)[R][number];

type RolePermissions = { [R in Resource]?: readonly Action<R>[] };

/**
 * Static permission matrix: role → resource → allowed actions. Anything not listed is denied.
 * For switchable permissions (`toggleable.ts`) this is only the default; the owner's settings in
 * `workspace_role_permission` / `workspace_member_permission` win (see `permission-service`).
 */
export const PERMISSIONS: Record<WorkspaceRole, RolePermissions> = {
	owner: {
		workspace: ["view", "edit", "delete"],
		member: ["view", "manage"],
		design: ["view", "viewPrivate", "create", "edit", "delete"],
		certificateTemplate: ["view", "create", "edit", "delete"],
		issuance: ["view", "create", "edit", "delete", "issue"],
		certificate: ["view", "delete", "approve", "submit", "export"],
		recipient: ["view", "edit", "delete"],
		export: ["view"],
		activity: ["view"],
	},
	admin: {
		workspace: ["view", "edit"],
		member: ["view"],
		design: ["view", "viewPrivate", "create", "edit", "delete"],
		certificateTemplate: ["view", "create", "edit", "delete"],
		issuance: ["view", "create", "edit", "delete", "issue"],
		certificate: ["view", "delete", "submit", "export"],
		recipient: ["view", "edit", "delete"],
		export: ["view"],
		activity: ["view"],
	},
	member: {
		workspace: ["view"],
		member: ["view"],
		design: ["view", "create", "edit"],
		certificateTemplate: ["view", "create", "edit"],
		issuance: ["view", "create", "edit", "delete", "issue"],
		certificate: ["view", "submit", "export"],
		recipient: ["view"],
		export: ["view"],
	},
	// ponytail: view-only until the designer's responsibilities are decided
	designer: {
		workspace: ["view"],
		member: ["view"],
		design: ["view"],
		certificateTemplate: ["view"],
		issuance: ["view"],
		certificate: ["view", "export"],
		recipient: ["view"],
		export: ["view"],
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
