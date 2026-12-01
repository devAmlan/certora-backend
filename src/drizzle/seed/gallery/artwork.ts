/**
 * SVG artwork for gallery templates, uploaded to S3 as `builtin/<name>.svg` by
 * `scripts/seed-gallery.ts`. Sizes are logical page px at 96 DPI (A4 landscape 1123×794,
 * portrait 794×1123), the unit design documents use. Colours are artwork, not theme tokens.
 */

import { ELEMENT_ARTWORK } from "./element-artwork";

export const A4_LANDSCAPE = { width: 1123, height: 794 } as const;
export const A4_PORTRAIT = { width: 794, height: 1123 } as const;

const WHITE = "#ffffff";
const CREAM = "#fdf8ec";
const GOLD = "#c9a227";
const RULE_GREY = "#d1d5db";

function svg(width: number, height: number, body: string): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** star polygon centred on (cx, cy) with `points` tips */
function star(
	cx: number,
	cy: number,
	outer: number,
	inner: number,
	points: number,
	fill: string,
): string {
	const coords = Array.from({ length: points * 2 }, (_, i) => {
		const r = i % 2 === 0 ? outer : inner;
		const angle = (Math.PI / points) * i - Math.PI / 2;
		return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
	});
	return `<polygon points="${coords.join(" ")}" fill="${fill}"/>`;
}

function line(
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	color: string,
	opacity = 1,
	width = 1.5,
): string {
	return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}"/>`;
}

/** Where the text layout expects rules: under the recipient name and the two signature lines. */
export type Rules = {
	nameRule: { cx: number; y: number; halfWidth: number };
	signatures: { y: number; xs: readonly number[]; width: number };
};

function rules({ nameRule, signatures }: Rules, color: string, opacity: number): string {
	return [
		line(
			nameRule.cx - nameRule.halfWidth,
			nameRule.y,
			nameRule.cx + nameRule.halfWidth,
			nameRule.y,
			color,
			opacity,
		),
		...signatures.xs.map((x) =>
			line(x, signatures.y, x + signatures.width, signatures.y, color, opacity),
		),
	].join("");
}

export const CENTERED_LANDSCAPE_RULES: Rules = {
	nameRule: { cx: A4_LANDSCAPE.width / 2, y: 322, halfWidth: 200 },
	signatures: { y: 555, xs: [150, 733], width: 240 },
};

export const BANDED_LANDSCAPE_RULES: Rules = {
	nameRule: { cx: 691, y: 322, halfWidth: 190 },
	signatures: { y: 555, xs: [360, 802], width: 220 },
};

export const HEADER_PORTRAIT_RULES: Rules = {
	nameRule: { cx: A4_PORTRAIT.width / 2, y: 482, halfWidth: 190 },
	signatures: { y: 760, xs: [90, 464], width: 240 },
};

/** double border with corner diamonds */
function classicLandscape(color: string): string {
	const { width: W, height: H } = A4_LANDSCAPE;
	const diamond = (x: number, y: number) =>
		`<polygon points="${x},${y - 11} ${x + 11},${y} ${x},${y + 11} ${x - 11},${y}" fill="${color}"/>`;
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${WHITE}"/>`,
			`<rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="${color}" stroke-width="10"/>`,
			`<rect x="42" y="42" width="${W - 84}" height="${H - 84}" fill="none" stroke="${color}" stroke-opacity="0.45" stroke-width="1.5"/>`,
			diamond(42, 42),
			diamond(W - 42, 42),
			diamond(42, H - 42),
			diamond(W - 42, H - 42),
			rules(CENTERED_LANDSCAPE_RULES, color, 0.55),
		].join(""),
	);
}

/** cream paper, gold double border and corner flourishes */
function ornateLandscape(): string {
	const { width: W, height: H } = A4_LANDSCAPE;
	const corner = [
		`<path d="M36 120 Q36 36 120 36" fill="none" stroke="${GOLD}" stroke-width="3"/>`,
		`<path d="M52 110 Q52 52 110 52" fill="none" stroke="${GOLD}" stroke-opacity="0.6" stroke-width="1.5"/>`,
		`<circle cx="64" cy="64" r="6" fill="${GOLD}"/>`,
	].join("");
	const corners = [
		`<g>${corner}</g>`,
		`<g transform="translate(${W} 0) scale(-1 1)">${corner}</g>`,
		`<g transform="translate(0 ${H}) scale(1 -1)">${corner}</g>`,
		`<g transform="translate(${W} ${H}) scale(-1 -1)">${corner}</g>`,
	].join("");
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${CREAM}"/>`,
			`<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="${GOLD}" stroke-width="4"/>`,
			`<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="${GOLD}" stroke-opacity="0.5" stroke-width="1.5"/>`,
			corners,
			rules(CENTERED_LANDSCAPE_RULES, GOLD, 0.8),
		].join(""),
	);
}

/** solid band down the left with translucent facets; content sits to its right */
function bandedLandscape(color: string): string {
	const { width: W, height: H } = A4_LANDSCAPE;
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${WHITE}"/>`,
			`<rect width="260" height="${H}" fill="${color}"/>`,
			`<polygon points="0,${H} 260,${H - 260} 260,${H}" fill="${WHITE}" fill-opacity="0.12"/>`,
			`<polygon points="0,0 200,0 0,320" fill="${WHITE}" fill-opacity="0.08"/>`,
			`<polygon points="60,${H / 2} 260,${H / 2 - 140} 260,${H / 2 + 140}" fill="${WHITE}" fill-opacity="0.1"/>`,
			`<rect x="260" y="0" width="8" height="${H}" fill="${color}" fill-opacity="0.35"/>`,
			`<rect x="300" y="${H - 44}" width="${W - 340}" height="4" fill="${color}" fill-opacity="0.6"/>`,
			rules(BANDED_LANDSCAPE_RULES, color, 0.5),
		].join(""),
	);
}

/** coloured triangles in two corners and a thin frame */
function ribbonLandscape(color: string): string {
	const { width: W, height: H } = A4_LANDSCAPE;
	const cornerBands = (flip: string) =>
		`<g transform="${flip}"><polygon points="0,0 240,0 0,240" fill="${color}"/><polygon points="0,270 270,0 296,0 0,296" fill="${color}" fill-opacity="0.45"/></g>`;
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${WHITE}"/>`,
			cornerBands(""),
			cornerBands(`translate(${W} ${H}) rotate(180)`),
			`<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="${RULE_GREY}" stroke-width="2"/>`,
			rules(CENTERED_LANDSCAPE_RULES, color, 0.5),
		].join(""),
	);
}

/** light border and an accent bar along the top */
function minimalLandscape(color: string): string {
	const { width: W, height: H } = A4_LANDSCAPE;
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${WHITE}"/>`,
			`<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="${RULE_GREY}" stroke-width="2"/>`,
			`<rect x="30" y="30" width="${W - 60}" height="10" fill="${color}"/>`,
			`<rect x="30" y="${H - 40}" width="160" height="10" fill="${color}" fill-opacity="0.5"/>`,
			rules(CENTERED_LANDSCAPE_RULES, color, 0.45),
		].join(""),
	);
}

/** coloured header band with facets over a white body */
function headerPortrait(color: string): string {
	const { width: W, height: H } = A4_PORTRAIT;
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${WHITE}"/>`,
			// border first so the header band covers its top edge
			`<rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="${color}" stroke-opacity="0.5" stroke-width="2"/>`,
			`<rect width="${W}" height="250" fill="${color}"/>`,
			`<polygon points="0,250 ${W},120 ${W},250" fill="${WHITE}" fill-opacity="0.1"/>`,
			`<polygon points="0,0 260,0 0,180" fill="${WHITE}" fill-opacity="0.08"/>`,
			rules(HEADER_PORTRAIT_RULES, color, 0.5),
		].join(""),
	);
}

/** the original starter design's frame (indigo border, card, rules and "completed" badge) */
function classicPortraitStarter(): string {
	const { width: W, height: H } = A4_PORTRAIT;
	const primary = "#4f39f6";
	const contentX = 80;
	const signatoryWidth = 222;
	const rightSignatoryX = W - contentX - signatoryWidth;
	const badge = { cx: W / 2, cy: 905, r: 63 };
	const dots = [
		[26, 26],
		[W - 26, 26],
		[26, H - 26],
		[W - 26, H - 26],
	]
		.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${WHITE}" fill-opacity="0.8"/>`)
		.join("");
	return svg(
		W,
		H,
		[
			`<rect width="${W}" height="${H}" fill="${primary}"/>`,
			dots,
			`<rect x="34" y="34" width="${W - 68}" height="${H - 68}" rx="24" fill="${WHITE}" stroke="${WHITE}" stroke-opacity="0.7" stroke-width="5"/>`,
			line(W / 2 - 190, 490, W / 2 + 190, 490, primary, 0.6),
			line(contentX, 940, contentX + signatoryWidth, 940, primary, 0.6),
			line(rightSignatoryX, 940, rightSignatoryX + signatoryWidth, 940, primary, 0.6),
			`<circle cx="${badge.cx}" cy="${badge.cy}" r="${badge.r}" fill="${primary}" fill-opacity="0.05" stroke="${primary}" stroke-opacity="0.4" stroke-width="3"/>`,
			star(badge.cx - 20, 872, 9, 4.05, 5, primary),
			star(badge.cx, 870, 11, 4.95, 5, primary),
			star(badge.cx + 20, 872, 9, 4.05, 5, primary),
		].join(""),
	);
}

export const SEAL_SIZE = { width: 110, height: 140 } as const;

/** rosette with two ribbon tails */
function seal(color: string, light: string): string {
	const { width: W, height: H } = SEAL_SIZE;
	const cx = W / 2;
	const cy = 55;
	return svg(
		W,
		H,
		[
			`<polygon points="${cx - 30},80 ${cx - 6},90 ${cx - 22},${H} ${cx - 34},${H - 16} ${cx - 46},${H - 6}" fill="${color}" fill-opacity="0.85"/>`,
			`<polygon points="${cx + 30},80 ${cx + 6},90 ${cx + 22},${H} ${cx + 34},${H - 16} ${cx + 46},${H - 6}" fill="${color}" fill-opacity="0.85"/>`,
			star(cx, cy, 54, 47, 24, color),
			`<circle cx="${cx}" cy="${cy}" r="41" fill="${light}"/>`,
			`<circle cx="${cx}" cy="${cy}" r="35" fill="none" stroke="${color}" stroke-width="2"/>`,
			star(cx, cy, 20, 8.5, 5, color),
		].join(""),
	);
}

/** artwork name (`builtin:<name>`) → SVG markup; includes the Elements-panel artwork */
export const ARTWORK: Readonly<Record<string, string>> = {
	...ELEMENT_ARTWORK,
	"frame-classic-navy-landscape": classicLandscape("#1e3a8a"),
	"frame-classic-burgundy-landscape": classicLandscape("#881337"),
	"frame-ornate-gold-landscape": ornateLandscape(),
	"frame-banded-teal-landscape": bandedLandscape("#0f766e"),
	"frame-banded-orange-landscape": bandedLandscape("#c2410c"),
	"frame-ribbon-red-landscape": ribbonLandscape("#b91c1c"),
	"frame-minimal-blue-landscape": minimalLandscape("#1d4ed8"),
	"frame-minimal-violet-landscape": minimalLandscape("#7c3aed"),
	"frame-header-emerald-portrait": headerPortrait("#047857"),
	"frame-classic-indigo-portrait": classicPortraitStarter(),
	"seal-gold": seal(GOLD, "#fff7dc"),
	"seal-navy": seal("#1e3a8a", "#e8efff"),
};
