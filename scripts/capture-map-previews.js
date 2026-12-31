import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const viktring = { lat: 46.58955, lng: 14.26922 };
const regionalCenters = {
    "usgs-topo": { lat: 39.99915, lng: -105.284 }, // Boulder
    swissimage: { lat: 46.9478, lng: 7.4526 } // Bern
};

async function capture(browser, origin, key, output) {
    const page = await browser.newPage({ viewport: { width: 400, height: 176 } });
    try {
        await page.route("https://analytics.gomogi.com/**", route => route.abort());
        // BKG can reset Chromium connections. Forward the same tile requests via Playwright.
        await page.route("https://sgx.geodatenzentrum.de/**", async route => {
            await route.fulfill({ response: await route.fetch() });
        });
        await page.addInitScript(key => localStorage.setItem("maphop-base-layer", key), key);
        const params = new URLSearchParams({ ...regionalCenters[key] ?? viktring, z: 14 });
        await page.goto(`${origin}?${params}`);
        await page.waitForFunction(() => window.previewReady || window.previewFailed);
        const selected = await page.locator('.layer-option[aria-checked="true"]').getAttribute("data-layer-key");
        if (selected !== key || await page.evaluate(() => window.previewFailed)) {
            throw new Error(`Could not load ${key}. Check provider availability before retrying.`);
        }

        await page.addStyleTag({ content: `
            body::before, body * { visibility: hidden !important; }
            .maplibregl-canvas { visibility: visible !important; }
        ` });
        const session = await page.context().newCDPSession(page);
        const { data } = await session.send("Page.captureScreenshot", { format: "webp", quality: 88 });
        await writeFile(`${output}/${key}.webp`, Buffer.from(data, "base64"));
        console.log(`Captured ${key}`);
    } finally {
        await page.close();
    }
}

// Only this temporary Vite server instruments the map. A style can load before its tiles do.
const server = await createServer({
    server: { host: "127.0.0.1", hmr: false, watch: null },
    plugins: [{
        name: "map-preview-ready",
        transform(code, id) {
            if (id.endsWith("/src/js/maphop.js")) return code + `
                map.on("error", event => {
                    if (event.sourceId !== "terrain-source") window.previewFailed = true;
                });
                map.once("idle", () => { window.previewReady = true; });
            `;
        }
    }]
});

let browser;
try {
    await server.listen();
    const { baseMapConfigs } = await server.ssrLoadModule("/js/map/base-map-registry.js");
    const keys = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(baseMapConfigs);
    for (const key of keys) {
        if (!Object.hasOwn(baseMapConfigs, key)) throw new Error(`Unavailable map style: ${key}`);
    }
    await mkdir(".playwright", { recursive: true });
    const output = await mkdtemp(".playwright/map-previews-");
    console.log(`Review screenshots in ${output}`);
    browser = await chromium.launch();
    for (const key of keys) {
        await capture(browser, server.resolvedUrls.local[0], key, output);
    }
} finally {
    await browser?.close();
    await server.close();
}
