import { z } from "@hono/zod-openapi";

export const BuiltinAssetParamSchema = z.object({
	file: z
		.string()
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.svg$/)
		.openapi({
			description: "Built-in asset file name: `<name>.svg` for an `assetId` of `builtin:<name>`",
			example: "seal-gold.svg",
			param: { name: "file", in: "path" },
		}),
});

export const SvgResponseSchema = z
	.string()
	.openapi({ description: "SVG markup", format: "binary", example: "<svg …/>" });
