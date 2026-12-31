import { test, expect } from '@playwright/test';
import { minimalStyle, openMenuSection, stubThirdPartyNetwork } from './support/network.js';

test.use({ reducedMotion: 'reduce' });

const baseMapRadio = (page, label) => page.getByRole('radio', { name: new RegExp(`^${label}`) });
const storedBaseLayer = page => page.evaluate(() => localStorage.getItem('maphop-base-layer'));

test('a first visit uses OpenFreeMap Liberty', async ({ page }) => {
    await stubThirdPartyNetwork(page);
    await page.goto('/');
    await openMenuSection(page, 'Map style');

    await expect(baseMapRadio(page, 'OpenFreeMap Liberty')).toBeChecked();
});

test('a keyboard switch keeps the previous choice checked until the style is ready', async ({ page }) => {
    await stubThirdPartyNetwork(page);
    await page.addInitScript(() => localStorage.setItem('maphop-base-layer', 'osm'));
    const response = Promise.withResolvers();
    await page.route('https://tiles.openfreemap.org/styles/liberty', async route => {
        await response.promise;
        await route.fulfill({ json: minimalStyle });
    });
    await page.goto('/');
    await page.locator('#layerMenuButton').click();
    await expect(page.locator('#mapsSectionToggle')).toContainText('OpenStreetMap');
    await page.locator('#mapsSectionToggle').click();
    const liberty = baseMapRadio(page, 'OpenFreeMap Liberty');
    await liberty.press('Enter');
    try {
        await expect(liberty).toHaveAttribute('aria-busy', 'true');
        await expect(baseMapRadio(page, 'OpenStreetMap')).toBeChecked();
        await expect(baseMapRadio(page, 'OpenTopoMap')).toBeDisabled();
        expect(await storedBaseLayer(page)).toBe('osm');
    } finally {
        response.resolve();
    }
    await expect(page.locator('#layerMenuButton')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.locator('#mapsSectionToggle')).toContainText('OpenFreeMap Liberty');
    await page.locator('#mapsSectionToggle').click();
    await expect(liberty).toBeChecked();
    await liberty.press('Space');
    await expect(page.locator('#layerMenuButton')).toBeFocused();
});

test('the chosen base map is restored after a reload', async ({ page }) => {
    await stubThirdPartyNetwork(page);
    await page.goto('/');
    await openMenuSection(page, 'Map style');
    await baseMapRadio(page, 'OpenTopoMap').click();

    await expect.poll(() => storedBaseLayer(page)).toBe('opentopo');

    await page.reload();
    await openMenuSection(page, 'Map style');
    await expect(baseMapRadio(page, 'OpenTopoMap')).toBeChecked();
    await expect(baseMapRadio(page, 'OpenFreeMap Liberty')).not.toBeChecked();
});

test('a base map whose style fails to load reverts to the previous one', async ({ page }) => {
    await stubThirdPartyNetwork(page, { failOpenFreeMapStyle: true });
    await page.addInitScript(() => localStorage.setItem('maphop-base-layer', 'osm'));
    await page.goto('/');
    await openMenuSection(page, 'Map style');
    await expect(baseMapRadio(page, 'OpenStreetMap')).toBeChecked();

    await baseMapRadio(page, 'OpenFreeMap Liberty').click();

    await expect(page.getByText('Unable to load OpenFreeMap Liberty.')).toBeVisible();
    await expect(baseMapRadio(page, 'OpenStreetMap')).toBeChecked();
    await expect(baseMapRadio(page, 'OpenFreeMap Liberty')).not.toBeChecked();
    expect(await storedBaseLayer(page)).toBe('osm');
});

test('switches between keyless providers with the correct tiles and credits', async ({ page }) => {
    test.setTimeout(90000);
    await stubThirdPartyNetwork(page);
    await page.goto('/');
    const credits = page.locator('#attributionText');
    const year = await page.evaluate(() => new Date().getFullYear());
    for (const [key, name, hostname, credit] of [
        ['mtbmap', 'MtbMap', 'tile.mtbmap.cz', '© OpenStreetMap contributors & USGS'],
        ['usgs-topo', 'USGS Topo · US only', 'basemap.nationalmap.gov', 'USGS The National Map'],
        ['swissimage', 'SWISSIMAGE · Switzerland', 'wmts.geo.admin.ch', '© swisstopo'],
        ['topplusopen', 'BKG TopPlusOpen · Germany', 'sgx.geodatenzentrum.de', `© BKG (${year}) dl-de/by-2-0, Datenquellen`]
    ]) {
        await openMenuSection(page, 'Map style');
        const [request] = await Promise.all([
            page.waitForRequest(req => new URL(req.url()).hostname === hostname),
            page.getByRole('radio', { name, exact: true }).click()
        ]);
        expect(new URL(request.url()).search).toBe('');
        await expect(credits).toHaveText(credit);
        expect(await storedBaseLayer(page)).toBe(key);
        await expect(page.locator('#mapsSectionToggle')).toContainText(name);
    }
});

test('the preview gallery fits the available space and browsing stays local', async ({ page }) => {
    test.setTimeout(60000);
    await stubThirdPartyNetwork(page);
    const inactiveRequests = [];
    page.on('request', request => {
        const url = new URL(request.url());
        if (url.protocol === 'https:' && !['tiles.openfreemap.org', 'tiles.mapterhorn.com', 'analytics.gomogi.com'].includes(url.hostname)) {
            inactiveRequests.push(url.hostname);
        }
    });
    await page.goto('/');
    await openMenuSection(page, 'Map style');
    const gallery = page.getByRole('radiogroup', { name: 'Base maps' });
    const options = gallery.getByRole('radio');
    const count = await options.count();
    expect([11, 13]).toContain(count);
    await expect(gallery.getByRole('radio', { checked: true })).toHaveCount(1);
    const previews = options.locator('img[alt=""]');
    await expect(previews).toHaveCount(count);
    await expect.poll(() => previews.evaluateAll(images => images.every(image =>
        image.complete && image.naturalWidth > 0
    ))).toBe(true);
    for (const [width, height, columns] of [[320, 568, 1], [390, 844, 2], [700, 768, 1], [1280, 720, 2]]) {
        await page.setViewportSize({ width, height });
        await expect.poll(() => gallery.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns);
        expect(await options.evaluateAll(nodes => nodes.every(node =>
            node.offsetWidth >= 48 && node.offsetHeight >= 48 && node.scrollWidth <= node.clientWidth
        ))).toBe(true);
        await options.last().focus();
        await options.last().hover();
        await expect(options.last()).toBeInViewport();
        await expect(page.locator('#menuBackButton')).toBeInViewport();
        await expect(page.locator('#menuCloseButton')).toBeInViewport();
    }
    expect(inactiveRequests).toEqual([]);
    expect(await storedBaseLayer(page)).toBeNull();
});

test.describe('phone gallery', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('a map can be selected by touch when the previews are unavailable', async ({ page }) => {
        await stubThirdPartyNetwork(page);
        await page.route('**/base-map-previews/*.webp', route => route.abort());
        await page.goto('/');
        await openMenuSection(page, 'Map style');
        const usgs = page.getByRole('radio', { name: 'USGS Topo · US only' });
        await usgs.scrollIntoViewIfNeeded();
        await expect(usgs.locator('img')).toHaveJSProperty('complete', true);
        await expect(usgs.locator('img')).toHaveJSProperty('naturalWidth', 0);
        await usgs.tap();
        await expect(page.locator('#attributionText')).toHaveText('USGS The National Map');
        expect(await storedBaseLayer(page)).toBe('usgs-topo');
    });
});
