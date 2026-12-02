import type { workspacePermission } from "@/drizzle/schema";
import type { Action, Resource } from "./permissions";

/** A permission the owner can switch per role / per person (`workspace_permission` enum). */
export type ToggleablePermission = (typeof workspacePermission.enumValues)[number];

type ToggleableInfo = { resource: Resource; action: string; label: string; description: string };

/** What each switchable permission guards, and how the settings screen describes it. */
export const TOGGLEABLE_PERMISSIONS: Record<ToggleablePermission, ToggleableInfo> = {
	"certificate.export": {
		resource: "certificate",
		action: "export",
		label: "Export & download certificates",
		description:
			"Bulk export (CSV, JSON, ZIP), single PDF/PNG downloads, and re-downloading files from Export History.",
	},
};

export const TOGGLEABLE_PERMISSION_KEYS = Object.keys(
	TOGGLEABLE_PERMISSIONS,
) as ToggleablePermission[];

/** The switchable permission guarding `action` on `resource`, or `null` if it's matrix-only. */
export function toggleableKey<R extends Resource>(
	resource: R,
	action: Action<R>,
): ToggleablePermission | null {
	return (
		TOGGLEABLE_PERMISSION_KEYS.find(
			(key) =>
				TOGGLEABLE_PERMISSIONS[key].resource === resource &&
				TOGGLEABLE_PERMISSIONS[key].action === action,
		) ?? null
	);
}
