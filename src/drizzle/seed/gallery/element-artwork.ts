/**
 * Elements-panel artwork, uploaded as `builtin:element-<id>` so the server renderer can draw it.
 * Ported verbatim from the frontend's `features/design-editor/element-catalog.ts` (and `svg.ts`):
 * keep both in sync — `scripts/seed-gallery.ts` uploads these, the editor shows its own copy.
 * Colours are artwork, not theme tokens.
 */

const INK = "#242424";
const GOLD = "#f5b301";
const BLUE = "#1d6ce0";
const NAVY = "#0b1f5c";
const CREAM = "#fff7e0";
const ICE = "#e8efff";

/** five-point star polygon centred on (cx, cy) */
function svgStar(cx: number, cy: number, outer: number, fill: string): string {
	const inner = outer * 0.45;
	const points = Array.from({ length: 10 }, (_, i) => {
		const r = i % 2 === 0 ? outer : inner;
		const angle = (Math.PI / 5) * i - Math.PI / 2;
		return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
	});
	return `<polygon points="${points.join(" ")}" fill="${fill}"/>`;
}

function svgDocument(width: number, height: number, body: string): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

function starRow(count: number, color: string): string {
	return Array.from({ length: count }, (_, i) => svgStar(20 + i * 40, 20, 16, color)).join("");
}

function starArc(color: string): string {
	const sizes = [8, 11, 15, 11, 8];
	return sizes
		.map((r, i) => svgStar(20 + i * 40, 46 - Math.sin((Math.PI * i) / 4) * 26, r, color))
		.join("");
}

function ribbon(color: string): string {
	const tail = `fill="${color}" fill-opacity="0.75"`;
	return [
		`<polygon points="0,38 22,30 22,62 0,58 10,48" ${tail}/>`,
		`<polygon points="240,38 218,30 218,62 240,58 230,48" ${tail}/>`,
		`<path d="M18 30 Q120 -2 222 30 L222 56 Q120 24 18 56 Z" fill="${color}"/>`,
	].join("");
}

function shield(stroke: string, fill: string): string {
	return `<polygon points="60,6 112,32 112,98 60,134 8,98 8,32" fill="${fill}" stroke="${stroke}" stroke-width="8" stroke-linejoin="round"/>`;
}

const ITEMS: [id: string, width: number, height: number, body: string][] = [
	["vertical-line", 8, 200, `<rect x="3" width="2" height="200" fill="${INK}"/>`],
	["horizontal-line", 300, 8, `<rect y="3" width="300" height="2" fill="${INK}"/>`],
	[
		"square",
		160,
		160,
		`<rect x="2" y="2" width="156" height="156" fill="none" stroke="${INK}" stroke-width="4"/>`,
	],
	[
		"circle",
		160,
		160,
		`<circle cx="80" cy="80" r="77" fill="none" stroke="${INK}" stroke-width="4"/>`,
	],
	[
		"rounded-rectangle",
		240,
		140,
		`<rect x="2" y="2" width="236" height="136" rx="20" fill="none" stroke="${INK}" stroke-width="4"/>`,
	],
	["star-arc", 200, 64, starArc(GOLD)],
	["star-row", 200, 40, starRow(5, GOLD)],
	["three-stars", 120, 40, starRow(3, GOLD)],
	["single-star", 80, 80, svgStar(40, 42, 38, GOLD)],
	["ribbon-blue", 240, 64, ribbon(BLUE)],
	["ribbon-navy", 240, 64, ribbon(NAVY)],
	["ribbon-gold", 240, 64, ribbon(GOLD)],
	["shield-gold", 120, 140, shield(GOLD, CREAM)],
	["shield-navy", 120, 140, shield(NAVY, ICE)],
	[
		"seal-gold",
		140,
		140,
		`<circle cx="70" cy="70" r="64" fill="${CREAM}" stroke="${GOLD}" stroke-width="8"/><circle cx="70" cy="70" r="50" fill="none" stroke="${GOLD}" stroke-width="2"/>`,
	],
];

/** `element-<id>` → SVG markup */
export const ELEMENT_ARTWORK: Readonly<Record<string, string>> = Object.fromEntries(
	ITEMS.map(([id, width, height, body]) => [`element-${id}`, svgDocument(width, height, body)]),
);
