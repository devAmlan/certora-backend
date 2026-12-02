import { OpenAPIHono } from "@hono/zod-openapi";
import { handleZodError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";
import { authMiddleware } from "@/middlewares/auth";
import { cacheStatusMiddleware } from "@/middlewares/cache-status";
import { activeWorkspaceMiddleware } from "@/middlewares/workspace";
import { registerCopyCertificateTemplate } from "./copy";
import { registerDeleteCertificateTemplate } from "./delete";
import { registerGetCertificateTemplate } from "./get";
import { registerGetAllCertificateTemplates } from "./get-all";
import { registerGetCertificateTemplateColumns } from "./get-columns";
import { registerGetCertificateTemplateOptions } from "./get-options";
import { registerPatchCertificateTemplate } from "./patch";
import { registerPostCertificateTemplate } from "./post";
import { registerPutCertificateTemplateDesigns } from "./put-designs";

/** Certificate templates in the active workspace (`/v1/certificate-templates`). */
export const certificateTemplatesApi = new OpenAPIHono<HonoEnv>({ defaultHook: handleZodError });

certificateTemplatesApi.use(authMiddleware);
certificateTemplatesApi.use(activeWorkspaceMiddleware);
certificateTemplatesApi.use(cacheStatusMiddleware);

// `/options` before `/{id}`, so "options" isn't read as an id
registerGetCertificateTemplateOptions(certificateTemplatesApi);
registerGetAllCertificateTemplates(certificateTemplatesApi);
registerPostCertificateTemplate(certificateTemplatesApi);
registerGetCertificateTemplate(certificateTemplatesApi);
registerGetCertificateTemplateColumns(certificateTemplatesApi);
registerPatchCertificateTemplate(certificateTemplatesApi);
registerDeleteCertificateTemplate(certificateTemplatesApi);
registerCopyCertificateTemplate(certificateTemplatesApi);
registerPutCertificateTemplateDesigns(certificateTemplatesApi);
