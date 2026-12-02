import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { invalidateCertificateCache } from "@/routes/v1/certificates/cache";
import { registerDeleteIssuance } from "./delete";
import { registerDeleteIssuanceColumn } from "./delete-column";
import { registerDeleteIssuanceRow } from "./delete-row";
import { registerGetIssuance } from "./get";
import { registerGetIssuanceJob } from "./get-job";
import { registerGetIssuancePreview } from "./get-preview";
import { registerGetIssuanceRows } from "./get-rows";
import { registerPatchIssuanceColumn } from "./patch-column";
import { registerPatchIssuanceRow } from "./patch-row";
import { registerPostIssuance } from "./post";
import { registerPostIssuanceColumn } from "./post-column";
import { registerPostIssuanceImport } from "./post-import";
import { registerPostIssuanceIssue } from "./post-issue";
import { registerPostIssuanceRows } from "./post-rows";

/** Issuing certificates (`/v1/issuances`): draft → recipients → preview → issue. */
export const issuancesApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

issuancesApi.use(authMiddleware);
issuancesApi.use(activeWorkspaceMiddleware);
// drafts' recipients show in the certificate list: any change to a draft makes it stale
issuancesApi.use(async (c, next) => {
	await next();
	if (c.req.method !== "GET" && c.res.ok) await invalidateCertificateCache();
});

registerPostIssuance(issuancesApi);
registerGetIssuance(issuancesApi);
registerDeleteIssuance(issuancesApi);
registerPostIssuanceColumn(issuancesApi);
registerPatchIssuanceColumn(issuancesApi);
registerDeleteIssuanceColumn(issuancesApi);
registerGetIssuanceRows(issuancesApi);
registerPostIssuanceRows(issuancesApi);
registerPostIssuanceImport(issuancesApi);
registerPatchIssuanceRow(issuancesApi);
registerDeleteIssuanceRow(issuancesApi);
registerGetIssuancePreview(issuancesApi);
registerPostIssuanceIssue(issuancesApi);
registerGetIssuanceJob(issuancesApi);
