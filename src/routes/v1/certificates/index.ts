import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerDeleteCertificate } from "./delete";
import { registerGetCertificate } from "./get";
import { registerGetAllCertificates } from "./get-all";
import { registerGetCertificateAttributes } from "./get-attributes";
import { registerGetCertificateDownload } from "./get-download";
import { registerGetCertificatePreview } from "./get-preview";
import { registerPostBulkDeleteCertificates } from "./post-bulk-delete";
import { registerPostBulkExportCertificates } from "./post-bulk-export";
import { registerPostReviewCertificates } from "./post-review";

/** Issued certificates in the active workspace (`/v1/certificates`). */
export const certificatesApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

certificatesApi.use(authMiddleware);
certificatesApi.use(activeWorkspaceMiddleware);
certificatesApi.use(cacheStatusMiddleware);

registerGetAllCertificates(certificatesApi);
// before /{id}
registerGetCertificateAttributes(certificatesApi);
registerGetCertificate(certificatesApi);
registerGetCertificateDownload(certificatesApi);
registerGetCertificatePreview(certificatesApi);
registerPostBulkDeleteCertificates(certificatesApi);
registerPostBulkExportCertificates(certificatesApi);
registerPostReviewCertificates(certificatesApi);
registerDeleteCertificate(certificatesApi);
