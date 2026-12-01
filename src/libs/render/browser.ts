import puppeteer, { type Browser, type Page } from "puppeteer-core";
import type { PageSize } from "./design-html";

const MAX_CONCURRENT = 4;
const RENDER_TIMEOUT_MS = 15_000;

function executablePath(): string {
	const path = process.env.CHROME_EXECUTABLE_PATH;
	if (!path) throw new Error("Missing required env var: CHROME_EXECUTABLE_PATH");
	return path;
}

let browser: Promise<Browser> | undefined;

/** One shared headless Chromium, (re)launched on demand. */
function getBrowser(): Promise<Browser> {
	browser ??= puppeteer
		.launch({
			executablePath: executablePath(),
			headless: true,
			args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
		})
		.then((instance) => {
			instance.on("disconnected", () => {
				browser = undefined;
			});
			console.log("✅ [render] browser started");
			return instance;
		})
		.catch((err: unknown) => {
			browser = undefined;
			throw err;
		});
	return browser;
}

let active = 0;
const waiting: (() => void)[] = [];

/** Runs `work` once a render slot is free (at most `MAX_CONCURRENT` pages at a time). */
async function withSlot<T>(work: () => Promise<T>): Promise<T> {
	if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
	active++;
	try {
		return await work();
	} finally {
		active--;
		waiting.shift()?.();
	}
}

async function withPage<T>(
	html: string,
	page: PageSize,
	scale: number,
	capture: (tab: Page) => Promise<T>,
): Promise<T> {
	return withSlot(async () => {
		const tab = await (await getBrowser()).newPage();
		try {
			tab.setDefaultTimeout(RENDER_TIMEOUT_MS);
			// no network: everything (fonts, images) is inlined
			await tab.setRequestInterception(true);
			tab.on("request", (request) => {
				if (request.url().startsWith("data:")) void request.continue();
				else void request.abort();
			});
			await tab.setViewport({ width: page.width, height: page.height, deviceScaleFactor: scale });
			await tab.setContent(html, { waitUntil: "load", timeout: RENDER_TIMEOUT_MS });
			// runs in the page (a string: the backend has no DOM types)
			await tab.evaluate("document.fonts.ready.then(() => true)");
			return await capture(tab);
		} finally {
			await tab.close().catch(() => undefined);
		}
	});
}

/** PNG of the page at `dpi` (96 = 1 page px per image px). */
export async function renderPng(html: string, page: PageSize, dpi = 150): Promise<Uint8Array> {
	return withPage(html, page, dpi / 96, (tab) =>
		tab.screenshot({ type: "png", clip: { x: 0, y: 0, width: page.width, height: page.height } }),
	);
}

/** Single-page PDF the exact size of the page, vector text included. */
export async function renderPdf(html: string, page: PageSize): Promise<Uint8Array> {
	return withPage(html, page, 1, (tab) =>
		tab.pdf({
			width: `${page.width}px`,
			height: `${page.height}px`,
			printBackground: true,
			pageRanges: "1",
			preferCSSPageSize: true,
		}),
	);
}

/** Closes the shared browser (tests, shutdown). */
export async function closeRenderer(): Promise<void> {
	const current = browser;
	browser = undefined;
	if (current) await (await current).close().catch(() => undefined);
}
