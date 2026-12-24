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
