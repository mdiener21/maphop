import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { expect, test } from '@playwright/test';
import { openMenuSection, stubThirdPartyNetwork } from '../e2e/support/network.js';

// The other production specs block workers; only these need the real one.
test.use({ serviceWorkers: 'allow' });

const buildDir = fileURLToPath(new URL('../../.playwright/production-dist', import.meta.url));
const contentTypes = {
    '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript',
    '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp'
};

// A server per test, so a test can deploy another build, break a file or go down for real.
async function startServer() {
    const state = { root: buildDir, isBroken: () => false };
    const server = createServer((request, response) => {
        const { pathname } = new URL(request.url, 'http://localhost');
        const file = join(state.root, pathname === '/' ? 'index.html' : pathname);
        if (state.isBroken(pathname) || !existsSync(file)) {
            response.writeHead(404).end();
            return;
        }
        // HTML that the HTTP cache may reuse must not leave an old page in a new install.
        const headers = { 'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream' };
        if (pathname !== '/sw.js') headers['Cache-Control'] = 'max-age=3600';
        response.writeHead(200, headers);
        createReadStream(file).pipe(response);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    state.url = `http://127.0.0.1:${server.address().port}`;
    state.stop = () => new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
    });
    return state;
}

let server;

test.beforeEach(async ({ context }) => {
    await stubThirdPartyNetwork(context);
    server = await startServer();
});

test.afterEach(() => server.stop());

async function visitOnce(page) {
    await page.goto(server.url);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

function cachedUrls(page) {
    return page.evaluate(async () => {
        const requests = await Promise.all((await caches.keys()).map(async name => (await caches.open(name)).keys()));
        return requests.flat().map(request => request.url);
    });
}

test('one online visit is enough to reopen the app and its saved places offline', async ({ page, context }) => {
    await visitOnce(page);
    await openMenuSection(page, 'Saved places');
    await page.getByRole('button', { name: 'Add favorite' }).click();
    await page.getByRole('button', { name: 'Save This Spot' }).click();
    await page.getByRole('textbox', { name: 'Favorite name' }).fill('Offline Spot');
    await page.getByRole('button', { name: 'Save Favorite' }).click();
    await expect(page.getByText('Saved Offline Spot.')).toBeVisible();

    const urls = await cachedUrls(page);
    expect(urls.every(url => url.startsWith(server.url))).toBe(true);
    expect(urls.filter(url => url.endsWith('.webp'))).toEqual([]);
    expect(urls.some(url => /maplibre-gl-worker.*\.js$/.test(url))).toBe(true);

    await server.stop();
    await context.route(url => url.protocol === 'https:', route => route.abort());

    await page.reload();
    await openMenuSection(page, 'Saved places');
    await expect(page.locator('.favorite-item', { hasText: 'Offline Spot' })).toBeVisible();

    for (const path of ['/index.html', '/?lat=46.6&lng=14.3&z=12']) {
        await page.goto(server.url + path);
        await openMenuSection(page, 'Saved places');
        await expect(page.locator('.favorite-item', { hasText: 'Offline Spot' })).toBeVisible();
    }
    // Shared links hold a location; they must not pile up in the cache.
    expect((await cachedUrls(page)).filter(url => url.includes('lat='))).toEqual([]);

    await page.goto(server.url + '/settings.html');
    await expect(page.locator('#exportFavoritesButton')).toBeVisible();
    await expect(page).toHaveTitle('Settings | Maphop');
    await page.goto(server.url + '/impressum.html');
    await expect(page).toHaveTitle('Legal | Maphop');
});

test('the manifest and every icon it lists are cached at install', async ({ page }) => {
    await visitOnce(page);
    const manifestUrl = await page.locator('link[rel="manifest"]').evaluate(link => link.href);
    const manifest = await (await page.request.get(manifestUrl)).json();
    const iconUrls = manifest.icons.map(({ src }) => new URL(src, manifestUrl).href);
    expect(iconUrls.length).toBeGreaterThan(0);

    for (const url of new Set(iconUrls)) {
        const response = await page.request.get(url);
        expect(response.status(), url).toBe(200);
        expect(response.headers()['content-type'], url).toBe('image/png');
    }
    expect(await cachedUrls(page)).toEqual(expect.arrayContaining([manifestUrl, ...iconUrls]));
    expect(new URL(manifest.start_url, manifestUrl).href).toBe(server.url + '/');
    expect(new URL(manifest.scope, manifestUrl).href).toBe(server.url + '/');
});

for (const path of ['/settings.html', '/impressum.html']) {
    test(`a first visit to ${path} makes the app available offline`, async ({ page }) => {
        await page.goto(server.url + path);
        await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10_000 });
        await server.stop();

        await page.goto(server.url);
        await expect(page.locator('#layerMenuButton')).toBeVisible();
    });
}

test('a new build replaces the cached app only once it is completely downloaded', async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const nextDir = testInfo.outputPath('next-build');
    await build({
        configFile: fileURLToPath(new URL('../../vite.config.js', import.meta.url)),
        logLevel: 'error',
        build: { outDir: nextDir },
        plugins: [{
            name: 'next-build-title',
            transformIndexHtml: html => html.replace(/<title>.*?<\/title>/s, '<title>Next build</title>')
        }]
    });

    await visitOnce(page);
    const oldTitle = await page.title();
    const oldCaches = await page.evaluate(() => caches.keys());
    expect(oldCaches).toHaveLength(1);

    const update = () => page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const found = new Promise(resolve => {
            registration.addEventListener('updatefound', () => resolve(registration.installing), { once: true });
        });
        await registration.update().catch(() => {});
        const worker = await found;
        return new Promise(resolve => {
            const settle = () => {
                if (['activated', 'redundant'].includes(worker.state)) resolve(worker.state);
            };
            worker.addEventListener('statechange', settle);
            settle();
        });
    });

    server.root = nextDir;
    server.isBroken = path => path.includes('maplibre-gl-worker');
    expect(await update()).toBe('redundant');
    // An online visit already shows the new page, but must not mix it into the old cache.
    await page.goto(server.url + '/?fresh');
    await expect(page).toHaveTitle('Next build');
    expect(await page.evaluate(() => caches.keys())).toEqual(oldCaches);
    const cachedTitle = () => page.evaluate(async () => {
        const html = await (await caches.match('/')).text();
        return new DOMParser().parseFromString(html, 'text/html').title;
    });
    expect(await cachedTitle()).toBe(oldTitle);

    server.isBroken = () => false;
    expect(await update()).toBe('activated');
    const newCaches = await page.evaluate(() => caches.keys());
    expect(newCaches).toHaveLength(1);
    expect(newCaches).not.toEqual(oldCaches);

    await server.stop();
    await page.goto(server.url);
    await expect(page).toHaveTitle('Next build');
});
