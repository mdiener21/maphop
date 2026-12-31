import { test, expect } from '@playwright/test';
import { stubThirdPartyNetwork } from '../e2e/support/network.js';

test.use({ reducedMotion: 'reduce' });

for (const width of [320, 390, 768, 1024, 1440]) {
    const viewport = { width, height: 844 };
    test(`map clicks inspect nearby places and respect selection modes at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        let searches = 0;
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await stubThirdPartyNetwork(page);
        await page.route('https://api.heigit.org/**', async route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/pelias/v1/reverse') {
                searches += 1;
                expect(url.searchParams.get('boundary.circle.radius')).toBe('0.1');
                const coordinates = [Number(url.searchParams.get('point.lon')), Number(url.searchParams.get('point.lat'))];
                await route.fulfill({ json: { features: [{
                    type: 'Feature', geometry: { type: 'Point', coordinates },
                    properties: { name: 'Campus café', label: 'Campus café, Welthandelsplatz 1, Wien', distance: 0.037 }
                }] } });
            } else if (url.pathname.startsWith('/openrouteservice/v2/directions/')) {
                const { coordinates } = route.request().postDataJSON();
                await route.fulfill({ json: { features: [{
                    type: 'Feature', geometry: { type: 'LineString', coordinates },
                    properties: { summary: { distance: 1200, duration: 600 } }
                }] } });
            } else await route.abort();
        });

        await page.goto('/');
        const canvas = page.locator('.maplibregl-canvas');
        await expect(canvas).toBeVisible();
        await canvas.click({ position: { x: viewport.width >= 700 ? 450 : 100, y: 200 } });
        const panel = page.getByRole('region', { name: 'Nearby places' });
        await expect(panel).toContainText('Campus café');
        await expect(panel).toContainText('Welthandelsplatz 1, Wien');
        await expect(panel).toContainText('37 m away');
        await expect(panel).toContainText('openrouteservice');
        const panelBounds = await page.locator('.nearby-places').boundingBox();
        expect(panelBounds.x).toBeGreaterThanOrEqual(0);
        expect(panelBounds.x + panelBounds.width).toBeLessThanOrEqual(viewport.width);
        expect(panelBounds.y + panelBounds.height).toBeGreaterThanOrEqual(viewport.height - 20);
        if (viewport.width >= 700) {
            expect(panelBounds.x).toBe(0);
            expect(panelBounds.y).toBe(0);
            expect(panelBounds.height).toBe(viewport.height);
            expect(panelBounds.width).toBeLessThanOrEqual(360);
            const recenter = await page.locator('#reCenterButton').boundingBox();
            if (recenter) expect(recenter.x).toBeGreaterThan(panelBounds.width);
        } else {
            expect(panelBounds.width).toBe(viewport.width);
            expect(panelBounds.y).toBeGreaterThan(viewport.height / 2);
        }
        await expect(page.locator('.nearby-places-popup')).toHaveCount(0);
        await page.screenshot({ path: `test-results/nearby-places-${viewport.width}.png` });
        await page.locator('.search-location-marker').click();
        expect(searches).toBe(1);
        await canvas.click({ position: { x: viewport.width >= 700 ? 450 : 100, y: 110 } });
        await expect.poll(() => searches).toBe(2);
        await expect(panel).toBeVisible();
        await expect(page.locator('.search-location-marker')).toHaveCount(1);

        await page.getByRole('button', { name: 'Clear nearby places' }).click();
        await expect(panel).toBeHidden();
        await expect(page.locator('.search-location-marker')).toHaveCount(0);
        await expect(canvas).toBeFocused();
        await canvas.click({ position: { x: 100, y: 200 } });
        await expect.poll(() => searches).toBe(3);

        await page.locator('#layerMenuButton').click();
        const menu = page.getByRole('region', { name: 'Map controls' });
        const menuBounds = await menu.boundingBox();
        if (viewport.width >= 700) {
            expect(menuBounds.y).toBe(0);
            expect(menuBounds.height).toBe(viewport.height);
            expect(menuBounds.x + menuBounds.width).toBe(viewport.width);
            expect(menuBounds.x).toBeGreaterThan(panelBounds.width);
            const credits = await page.locator('#attributionWidget').boundingBox();
            expect(credits.x).toBeGreaterThanOrEqual(panelBounds.width);
            expect(credits.x + credits.width).toBeLessThanOrEqual(menuBounds.x);
            const location = await page.locator('#mapLocationToggleButton').boundingBox();
            expect(location.y + location.height).toBeLessThan(credits.y);
        }
        await page.screenshot({ path: `test-results/docked-panels-${viewport.width}.png` });
        await page.getByRole('button', { name: 'Clear search' }).click();
        await expect(panel).toBeHidden();
        await expect(page.locator('.search-location-marker')).toHaveCount(0);
        await page.locator('#routingSectionToggle').click();
        await page.locator('#routeStartButton').click();
        await canvas.click({ position: { x: 100, y: 200 } });
        await expect(page.locator('#routeStartButton')).toHaveText('Change start on map');
        expect(searches).toBe(3);
        await expect(panel).toBeHidden();
        await page.locator('#routeDestinationButton').click();
        await canvas.click({ position: { x: 260, y: 200 } });
        await expect(page.locator('#routeSummary')).toBeVisible();
        await canvas.click({ position: { x: 70, y: 110 } });
        await expect(panel).toBeVisible();
        await expect(page.locator('#routeSummary')).toBeHidden();
        await page.getByRole('button', { name: 'Close nearby places' }).click();
        await expect(panel).toBeHidden();
        await expect(page.locator('#routeSummary')).toBeVisible();
        await expect(page.locator('#routeSummaryDistance')).toHaveText('1.2 km');
        await page.locator('#layerMenuButton').click();
        await page.locator('#routingSectionToggle').click();
        await page.locator('#closeRoutingButton').click();
        await page.locator('#menuBackButton').click();
        await page.locator('#favoritesSectionToggle').click();
        await page.locator('#saveFavoriteButton').click();
        await expect(page.locator('#favoriteSelectionOverlay')).toBeVisible();
        await canvas.click({ position: { x: 100, y: 150 } });
        expect(searches).toBe(4);
        await expect(panel).toBeHidden();
        await page.locator('#cancelFavoriteSelectionButton').click();
        expect(errors).toEqual([]);
    });
}

for (const width of [390, 1280]) {
    test(`nearby panel routes from and to the pinned spot at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        const routeRequests = [];
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await stubThirdPartyNetwork(page);
        await page.route('https://api.heigit.org/**', async route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/pelias/v1/reverse') {
                const coordinates = [Number(url.searchParams.get('point.lon')), Number(url.searchParams.get('point.lat'))];
                await route.fulfill({ json: { features: [{
                    type: 'Feature', geometry: { type: 'Point', coordinates },
                    properties: { name: 'Campus café', label: 'Campus café, Welthandelsplatz 1, Wien', distance: 0.037 }
                }] } });
            } else if (url.pathname.startsWith('/openrouteservice/v2/directions/')) {
                const { coordinates } = route.request().postDataJSON();
                routeRequests.push(coordinates);
                await route.fulfill({ json: { features: [{
                    type: 'Feature', geometry: { type: 'LineString', coordinates },
                    properties: { summary: { distance: 1200, duration: 600 } }
                }] } });
            } else await route.abort();
        });

        await page.goto('/');
        const canvas = page.locator('.maplibregl-canvas');
        await expect(canvas).toBeVisible();
        const x = width >= 700 ? 450 : 100;
        const panel = page.getByRole('region', { name: 'Nearby places' });
        const routeFrom = panel.getByRole('button', { name: 'Route from here' });
        const routeTo = panel.getByRole('button', { name: 'Route to here' });

        await canvas.click({ position: { x, y: 200 } });
        await expect(panel).toContainText('Campus café');
        await expect(routeTo).toBeHidden();
        const fromBounds = await routeFrom.boundingBox();
        expect(fromBounds.height).toBeGreaterThanOrEqual(44);
        await routeFrom.click();
        await expect(panel).toBeHidden();
        await expect(page.locator('.search-location-marker')).toHaveCount(0);
        await expect(page.locator('#routeStartButton')).toHaveText('Change start on map');
        await expect(page.locator('#routeStatus')).toHaveText('Now select a destination.');
        expect(routeRequests).toHaveLength(0);

        await page.getByRole('button', { name: 'Close map controls' }).click();
        await canvas.click({ position: { x, y: 120 } });
        await expect(panel).toContainText('Campus café');
        await routeTo.focus();
        await page.keyboard.press('Enter');
        await expect(panel).toBeHidden();
        await expect(page.locator('#routeSummary')).toBeVisible();
        await expect(page.locator('#routeSummaryDistance')).toHaveText('1.2 km');
        expect(routeRequests).toHaveLength(1);
        expect(routeRequests[0]).toHaveLength(2);
        // Start was tapped lower on screen (y 200) than the destination (y 120), so it lies further south.
        expect(routeRequests[0][0][1]).toBeLessThan(routeRequests[0][1][1]);
        expect(errors).toEqual([]);
    });
}

test('route picks and the favorite crosshair replace each other', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 844 });
    const requests = [];
    await stubThirdPartyNetwork(page);
    await page.route('https://api.heigit.org/**', async route => {
        requests.push(new URL(route.request().url()).pathname);
        await route.fulfill({ json: { features: [] } });
    });

    await page.goto('/');
    const canvas = page.locator('.maplibregl-canvas');
    const overlay = page.locator('#favoriteSelectionOverlay');
    await expect(canvas).toBeVisible();
    await page.locator('#layerMenuButton').click();
    await page.locator('#routingSectionToggle').click();
    await page.locator('#routeStartButton').click();
    await canvas.click({ position: { x: 450, y: 200 } });
    await expect(page.locator('#routeStartButton')).toHaveText('Change start on map');
    await page.locator('#routeDestinationButton').click();

    // Add Favorite takes over from the unfinished destination pick.
    await page.locator('#layerMenuButton').click();
    await page.locator('#menuBackButton').click();
    await page.locator('#favoritesSectionToggle').click();
    await page.locator('#saveFavoriteButton').click();
    await expect(overlay).toBeVisible();
    await canvas.click({ position: { x: 450, y: 120 } });
    await expect(page.locator('.route-pin')).toHaveCount(1);
    await expect(page.locator('#routeDestinationButton')).toHaveText('Select destination on map');
    await expect(page.locator('#routeStatus')).toHaveText('');

    // A route pick takes over from the crosshair.
    await page.locator('#layerMenuButton').click();
    await page.locator('#routingSectionToggle').click();
    await page.locator('#routeDestinationButton').click();
    await expect(overlay).toBeHidden();
    expect(requests).toEqual([]);
    await canvas.click({ position: { x: 450, y: 120 } });
    await expect(page.locator('.route-pin')).toHaveCount(2);
    await expect.poll(() => requests).toEqual(['/openrouteservice/v2/directions/foot-hiking/geojson']);
});
