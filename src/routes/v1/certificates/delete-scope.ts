import type { Context } from "hono";
import type { HonoEnv } from "@/libs/types/hono-types";
import type { DeleteScope } from "@/repositories/certificate";

/** what the caller may delete: owners anything, others only their own certificates that aren't issued */
export function deleteScopeFor(c: Context<HonoEnv>): DeleteScope {
	return c.get("workspace").role === "owner"
		? { kind: "all" }
		: { kind: "own-unissued", userId: c.get("user").id };
}
