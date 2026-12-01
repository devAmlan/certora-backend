import {
	A4_LANDSCAPE,
	A4_PORTRAIT,
	BANDED_LANDSCAPE_RULES,
	CENTERED_LANDSCAPE_RULES,
	HEADER_PORTRAIT_RULES,
	type Rules,
	SEAL_SIZE,
} from "./artwork";

/**
 * Starter gallery templates, upserted by `scripts/seed-gallery.ts` (keyed by `slug`).
 * Documents use the design document format (`schemaVersion` 1); image elements reference
 * artwork from `artwork.ts` as `builtin:<name>`.
 */

const INK = "#1f2937";
const MUTED = "#6b7280";
const WHITE = "#ffffff";
const QR_COLOR = "#1f2937";

type PageSize = { width: number; height: number };
type FontFamily = "sans" | "serif" | "script";

type TextInit = {
	id: string;
	text: string;
	y: number;
	fontSize: number;
	x: number;
	width: number;
	fontWeight?: number;
	fontFamily?: FontFamily;
	isUppercase?: boolean;
	isItalic?: boolean;
	letterSpacing?: number;
	color?: string;
};

function text(init: TextInit) {
	return {
		kind: "text" as const,
		rotation: 0,
		isLocked: false,
		fontWeight: 400,
		fontFamily: "sans" as FontFamily,
		isUppercase: false,
		isItalic: false,
		letterSpacing: 0,
		color: INK,
		...init,
	};
}

function image(
	id: string,
	asset: string,
	name: string,
	x: number,
	y: number,
	width: number,
	height: number,
	isLocked = false,
) {
	return {
		id,
		kind: "image" as const,
		assetId: `builtin:${asset}`,
		name,
		x,
		y,
		width,
		height,
		rotation: 0,
		isLocked,
	};
}

function frame(asset: string, page: PageSize) {
	return image("frame", asset, "Frame", 0, 0, page.width, page.height, true);
}

function verificationQr(x: number, y: number, size = 80) {
	return {
		id: "verification-qr",
		kind: "qr" as const,
		source: "verification" as const,
		value: "[certificate.verification_url]",
		color: QR_COLOR,
		x,
		y,
		width: size,
		rotation: 0,
		isLocked: false,
	};
}

/** centred text box of `width` around `cx` */
function centredText(cx: number, width: number, init: Omit<TextInit, "x" | "width">) {
	return text({ ...init, x: cx - width / 2, width });
}

/** issuer name above the left rule, issue date above the right rule, captions below */
function signatures(rules: Rules, captionColor = MUTED) {
	const { y, xs, width } = rules.signatures;
	const [left = 0, right = 0] = xs;
	return [
		text({
			id: "issuer-signature",
			text: "[issuer.name]",
			x: left,
			width,
			y: y - 30,
			fontSize: 15,
			fontWeight: 600,
		}),
		text({
			id: "issuer-caption",
			text: "Issued by",
			x: left,
			width,
			y: y + 10,
			fontSize: 12,
			isUppercase: true,
			letterSpacing: 1,
			color: captionColor,
		}),
		text({
			id: "date-signature",
			text: "[certificate.issued_on]",
			x: right,
			width,
			y: y - 30,
			fontSize: 15,
			fontWeight: 600,
		}),
		text({
			id: "date-caption",
			text: "Date of issue",
			x: right,
			width,
			y: y + 10,
			fontSize: 12,
			isUppercase: true,
			letterSpacing: 1,
			color: captionColor,
		}),
	];
}

type LandscapeTheme = {
	frame: string;
	rules: Rules;
	accent: string;
	title: string;
	intro: string;
	description: string;
	seal?: string;
	/** top-left of the verification QR; defaults to the bottom-right corner */
	qr?: { x: number; y: number };
};

/** issuer · title · "this certifies" · name · description · signatures · seal · ID · QR */
function landscapeDocument(theme: LandscapeTheme, customAttributes: CustomAttribute[] = []) {
	const page = A4_LANDSCAPE;
	const cx = theme.rules.nameRule.cx;
	const contentWidth = theme.rules === BANDED_LANDSCAPE_RULES ? 700 : 860;
	const sealY = 470;
	return {
		schemaVersion: 1 as const,
		page: { size: "a4" as const, orientation: "landscape" as const },
		customAttributes,
		elements: [
			frame(theme.frame, page),
			centredText(cx, 700, {
				id: "issuer",
				text: "[issuer.name]",
				y: 92,
				fontSize: 14,
				isUppercase: true,
				letterSpacing: 2,
				color: MUTED,
			}),
			centredText(cx, contentWidth, {
				id: "title",
				text: theme.title,
				y: 122,
				fontSize: 46,
				fontFamily: "serif",
				color: theme.accent,
			}),
			centredText(cx, 600, {
				id: "intro",
				text: theme.intro,
				y: 205,
				fontSize: 14,
				isUppercase: true,
				letterSpacing: 1.5,
				color: MUTED,
			}),
			centredText(cx, contentWidth, {
				id: "recipient",
				text: "[recipient.name]",
				y: 238,
				fontSize: 50,
				fontFamily: "serif",
				isItalic: true,
			}),
			centredText(cx, Math.min(contentWidth, 700), {
				id: "description",
				text: theme.description,
				y: 345,
				fontSize: 15,
				color: MUTED,
			}),
			...signatures(theme.rules),
			...(theme.seal
				? [
						image(
							"seal",
							theme.seal,
							"Seal",
							cx - SEAL_SIZE.width / 2,
							sealY,
							SEAL_SIZE.width,
							SEAL_SIZE.height,
						),
					]
				: []),
			centredText(cx, 560, {
				id: "certificate-id",
				text: "Certificate ID: [certificate.uuid]",
				y: 690,
				fontSize: 11,
				color: MUTED,
			}),
			verificationQr(theme.qr?.x ?? page.width - 144, theme.qr?.y ?? page.height - 144),
		],
	};
}

type CustomAttribute = {
	placeholder: string;
	label: string;
	group: "custom";
	type: "text" | "date" | "email";
	scope: "certificate" | "fixed";
	dateFormat: string | null;
	isCustom: true;
};

const CPD_HOURS: CustomAttribute = {
	placeholder: "[custom.cpd_hours]",
	label: "CPD Hours",
	group: "custom",
	type: "text",
	scope: "certificate",
	dateFormat: null,
	isCustom: true,
};

/** the original starter design, unchanged except that its frame now comes from S3 */
function starterPortraitDocument() {
	const page = A4_PORTRAIT;
	const primary = "#4f39f6";
	const contentX = 80;
	const contentWidth = page.width - contentX * 2;
	const signatoryWidth = 222;
	const rightSignatoryX = page.width - contentX - signatoryWidth;
	// the starter's default text colour
	const full = (init: Omit<TextInit, "x" | "width">) =>
		text({ color: "#242424", ...init, x: contentX, width: contentWidth });
	const signatory = (id: string, x: number, name: string, role: string) => [
		text({
			id: `${id}-name`,
			text: name,
			x,
			width: signatoryWidth,
			y: 914,
			fontSize: 16,
			fontWeight: 600,
			isUppercase: true,
			color: "#242424",
		}),
		text({
			id: `${id}-role`,
			text: role,
			x,
			width: signatoryWidth,
			y: 950,
			fontSize: 14,
			color: "#737373",
		}),
	];
	return {
		schemaVersion: 1 as const,
		page: { size: "a4" as const, orientation: "portrait" as const },
		customAttributes: [],
		elements: [
			frame("frame-classic-indigo-portrait", page),
			full({ id: "issuer", text: "[issuer.name]", y: 100, fontSize: 14, color: "#737373" }),
			full({
				id: "title",
				text: "Certificate\nof participation",
				y: 150,
				fontSize: 60,
				fontFamily: "serif",
				color: primary,
			}),
			full({
				id: "certify",
				text: "This is to certify that",
				y: 362,
				fontSize: 14,
				isUppercase: true,
				letterSpacing: 1,
				color: "#737373",
			}),
			full({
				id: "recipient",
				text: "[recipient.name]",
				y: 404,
				fontSize: 56,
				fontFamily: "serif",
				isItalic: true,
			}),
			full({
				id: "description",
				text: "demonstrated exceptional engagement and involvement during the [certificate_template.name], exhibiting an enthusiastic and dedicated approach and actively participating throughout.",
				y: 522,
				fontSize: 14,
				color: "#737373",
			}),
			...signatory("left-signatory", contentX, "Dr. Abbie Robbins", "Manager"),
			...signatory("right-signatory", rightSignatoryX, "James Fraser", "CTO"),
			text({
				id: "badge-label",
				text: "Completed",
				x: page.width / 2 - 50,
				width: 100,
				y: 892,
				fontSize: 13,
				fontWeight: 600,
				isUppercase: true,
				color: primary,
			}),
			text({
				id: "badge-year",
				text: "2026",
				x: page.width / 2 - 50,
				width: 100,
				y: 912,
				fontSize: 13,
				color: primary,
			}),
			full({
				id: "certificate-id",
				text: "Certificate ID: [certificate.uuid] · Issuing Date: [certificate.issued_on]",
				y: 1008,
				fontSize: 12,
				color: "#737373",
			}),
		],
	};
}

/** emerald header with the title in white, body below */
function headerPortraitDocument() {
	const page = A4_PORTRAIT;
	const cx = page.width / 2;
	return {
		schemaVersion: 1 as const,
		page: { size: "a4" as const, orientation: "portrait" as const },
		customAttributes: [],
		elements: [
			frame("frame-header-emerald-portrait", page),
			centredText(cx, 600, {
				id: "issuer",
				text: "[issuer.name]",
				y: 72,
				fontSize: 14,
				isUppercase: true,
				letterSpacing: 2,
				color: WHITE,
			}),
			centredText(cx, 640, {
				id: "title",
				text: "Certificate of Completion",
				y: 112,
				fontSize: 44,
				fontFamily: "serif",
				color: WHITE,
			}),
			centredText(cx, 560, {
				id: "intro",
				text: "This is to certify that",
				y: 362,
				fontSize: 14,
				isUppercase: true,
				letterSpacing: 1.5,
				color: MUTED,
			}),
			centredText(cx, 640, {
				id: "recipient",
				text: "[recipient.name]",
				y: 400,
				fontSize: 46,
				fontFamily: "serif",
				isItalic: true,
			}),
			centredText(cx, 600, {
				id: "description",
				text: "has successfully completed [certificate_template.name], meeting every requirement of the programme with commitment and care.",
				y: 512,
				fontSize: 15,
				color: MUTED,
			}),
			...signatures(HEADER_PORTRAIT_RULES),
			image(
				"seal",
				"seal-gold",
				"Seal",
				cx - SEAL_SIZE.width / 2,
				690,
				SEAL_SIZE.width,
				SEAL_SIZE.height,
			),
			centredText(cx, 500, {
				id: "certificate-id",
				text: "Certificate ID: [certificate.uuid]",
				y: 1010,
				fontSize: 11,
				color: MUTED,
			}),
			verificationQr(page.width - 140, page.height - 140),
		],
	};
}

export type GallerySeedTemplate = {
	slug: string;
	name: string;
	category:
		| "course"
		| "cpd"
		| "completion"
		| "participation"
		| "webinar"
		| "training"
		| "recognition"
		| "achievement";
	orientation: "landscape" | "portrait";
	sortOrder: number;
	document: unknown;
};

export const GALLERY_TEMPLATES: readonly GallerySeedTemplate[] = [
	{
		slug: "completion-classic-navy",
		name: "Classic Completion",
		category: "completion",
		orientation: "landscape",
		sortOrder: 10,
		document: landscapeDocument({
			frame: "frame-classic-navy-landscape",
			rules: CENTERED_LANDSCAPE_RULES,
			accent: "#1e3a8a",
			title: "Certificate of Completion",
			intro: "This is to certify that",
			description:
				"has successfully completed [certificate_template.name], demonstrating dedication and a thorough command of the material.",
			seal: "seal-gold",
		}),
	},
	{
		slug: "course-banded-teal",
		name: "Modern Course",
		category: "course",
		orientation: "landscape",
		sortOrder: 20,
		document: landscapeDocument({
			frame: "frame-banded-teal-landscape",
			rules: BANDED_LANDSCAPE_RULES,
			accent: "#0f766e",
			title: "Course Certificate",
			intro: "Proudly presented to",
			description:
				"for successfully completing the course [certificate_template.name] and all of its assessments.",
		}),
	},
	{
		slug: "cpd-minimal-blue",
		name: "CPD Record",
		category: "cpd",
		orientation: "landscape",
		sortOrder: 30,
		document: landscapeDocument(
			{
				frame: "frame-minimal-blue-landscape",
				rules: CENTERED_LANDSCAPE_RULES,
				accent: "#1d4ed8",
				title: "CPD Certificate",
				intro: "This is to certify that",
				description:
					"has completed [certificate_template.name], earning [custom.cpd_hours] hours of Continuing Professional Development.",
				seal: "seal-navy",
			},
			[CPD_HOURS],
		),
	},
	{
		slug: "participation-ribbon-red",
		name: "Bold Participation",
		category: "participation",
		orientation: "landscape",
		sortOrder: 40,
		document: landscapeDocument({
			frame: "frame-ribbon-red-landscape",
			rules: CENTERED_LANDSCAPE_RULES,
			accent: "#b91c1c",
			title: "Certificate of Participation",
			intro: "This is to certify that",
			description:
				"took an active part in [certificate_template.name], contributing with enthusiasm and commitment.",
			// bottom-left: the bottom-right corner is covered by the red ribbon
			qr: { x: 64, y: 650 },
		}),
	},
	{
		slug: "webinar-minimal-violet",
		name: "Webinar Attendance",
		category: "webinar",
		orientation: "landscape",
		sortOrder: 50,
		document: landscapeDocument({
			frame: "frame-minimal-violet-landscape",
			rules: CENTERED_LANDSCAPE_RULES,
			accent: "#7c3aed",
			title: "Certificate of Attendance",
			intro: "This is to certify that",
			description: "attended the webinar [certificate_template.name] in full.",
		}),
	},
	{
		slug: "training-banded-orange",
		name: "Training Programme",
		category: "training",
		orientation: "landscape",
		sortOrder: 60,
		document: landscapeDocument({
			frame: "frame-banded-orange-landscape",
			rules: BANDED_LANDSCAPE_RULES,
			accent: "#c2410c",
			title: "Training Certificate",
			intro: "Awarded to",
			description:
				"for completing the training programme [certificate_template.name] and demonstrating the skills it covers.",
		}),
	},
	{
		slug: "recognition-classic-burgundy",
		name: "Recognition",
		category: "recognition",
		orientation: "landscape",
		sortOrder: 70,
		document: landscapeDocument({
			frame: "frame-classic-burgundy-landscape",
			rules: CENTERED_LANDSCAPE_RULES,
			accent: "#881337",
			title: "Certificate of Recognition",
			intro: "Presented to",
			description:
				"in recognition of outstanding contribution and commitment to [certificate_template.name].",
			seal: "seal-gold",
		}),
	},
	{
		slug: "achievement-ornate-gold",
		name: "Gold Achievement",
		category: "achievement",
		orientation: "landscape",
		sortOrder: 80,
		document: landscapeDocument({
			frame: "frame-ornate-gold-landscape",
			rules: CENTERED_LANDSCAPE_RULES,
			accent: "#8a6d10",
			title: "Certificate of Achievement",
			intro: "This is proudly awarded to",
			description: "for exceptional achievement in [certificate_template.name].",
			seal: "seal-gold",
			// clear of the corner flourish
			qr: { x: 953, y: 604 },
		}),
	},
	{
		slug: "participation-classic-indigo-portrait",
		name: "Classic Participation",
		category: "participation",
		orientation: "portrait",
		sortOrder: 90,
		document: starterPortraitDocument(),
	},
	{
		slug: "completion-header-emerald-portrait",
		name: "Emerald Completion",
		category: "completion",
		orientation: "portrait",
		sortOrder: 100,
		document: headerPortraitDocument(),
	},
];
