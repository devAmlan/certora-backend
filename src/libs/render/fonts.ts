import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/**
 * The fonts the frontend loads (`@fontsource-variable/*` default CSS: upright faces only, so italic
 * is synthesized the same way in both). Latin and Latin Extended cover certificate text.
 */
const FACES: { family: string; weight: string; file: string }[] = [
	{
		family: "Geist Variable",
		weight: "100 900",
		file: "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
	},
	{
		family: "Geist Variable",
		weight: "100 900",
		file: "@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2",
	},
	{
		family: "Source Serif 4 Variable",
		weight: "200 900",
		file: "@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2",
	},
	{
		family: "Source Serif 4 Variable",
		weight: "200 900",
		file: "@fontsource-variable/source-serif-4/files/source-serif-4-latin-ext-wght-normal.woff2",
	},
	{
		family: "Dancing Script Variable",
		weight: "400 700",
		file: "@fontsource-variable/dancing-script/files/dancing-script-latin-wght-normal.woff2",
	},
	{
		family: "Dancing Script Variable",
		weight: "400 700",
		file: "@fontsource-variable/dancing-script/files/dancing-script-latin-ext-wght-normal.woff2",
	},
];

let css: string | undefined;

/** `@font-face` rules with the fonts embedded as base64, read once. */
export function fontFaceCss(): string {
	css ??= FACES.map(({ family, weight, file }) => {
		const data = readFileSync(require.resolve(file)).toString("base64");
		return `@font-face{font-family:'${family}';font-style:normal;font-display:block;font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2');}`;
	}).join("");
	return css;
}

/** Same stacks as the frontend's `--font-sans`, `--font-serif` and `--font-script`. */
export const FONT_STACKS = {
	sans: "'Geist Variable', sans-serif",
	serif: "'Source Serif 4 Variable', Georgia, serif",
	script: "'Dancing Script Variable', cursive",
} as const;
