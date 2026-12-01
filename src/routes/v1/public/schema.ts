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

export const CertificateCodeParamSchema = z.object({
	code: z
		.string()
		.regex(/^[A-Za-z0-9]{16}$/)
		.transform((code) => code.toUpperCase())
		.openapi({
			description: "Public certificate code (16 letters and digits)",
			example: "7K2QX9M4A1BZ0P3R",
			param: { name: "code", in: "path" },
		}),
});

export const PublicCertificateSchema = z
	.object({
		code: z.string().openapi({ description: "Certificate code", example: "7K2QX9M4A1BZ0P3R" }),
		recipientName: z.string().openapi({ description: "Name as printed", example: "Ishaan Gupta" }),
		issuerName: z.string().openapi({ description: "Issuing organisation", example: "test org" }),
		certificateTemplateName: z
			.string()
			.openapi({ description: "What the certificate is for", example: "The AI Notes" }),
		certificateTemplateDescription: z
			.string()
			.nullable()
			.openapi({ description: "Template description, if any", example: null }),
		issueDate: z.iso.date().openapi({ description: "Issue date", example: "2026-11-28" }),
		expirationDate: z.iso
			.date()
			.nullable()
			.openapi({ description: "Expiry date, if any", example: "2027-11-28" }),
		status: z
			.enum(["valid", "expired"])
			.openapi({ description: "Whether the certificate is currently valid", example: "valid" }),
		imageUrl: z.url().openapi({
			description: "PNG of the certificate",
			example: "https://api.example.com/v1/public/certificates/7K2QX9M4A1BZ0P3R/image",
		}),
	})
	.openapi("PublicCertificate");

export const PublicDownloadQuerySchema = z.object({
	format: z
		.enum(["pdf", "png"])
		.default("pdf")
		.openapi({ description: "PDF or PNG (300 dpi)", example: "pdf" }),
});

export const BinaryResponseSchema = z
	.string()
	.openapi({ description: "Binary file", format: "binary" });
