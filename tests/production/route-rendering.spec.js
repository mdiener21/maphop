import { test, expect } from '@playwright/test';
import { stubThirdPartyNetwork } from '../e2e/support/network.js';

async function stubRouting(page) {
    await stubThirdPartyNetwork(page);
    await page.route('https://api.heigit.org/openrouteservice/v2/directions/**', async route => {
        const { coordinates } = route.request().postDataJSON();
        const ascent = 150;
        const descent = 0;
        const segments = coordinates.length === 3
            ? [
                { distance: 800, duration: 400, ascent: 100, descent },
                { distance: 400, duration: 200, ascent: 50, descent }
            ]
            : [{ distance: 1200, duration: 600, ascent, descent }];
        await route.fulfill({ json: {
            type: 'FeatureCollection',
            features: [{
                type: 'Feature',
                geometry: { type: 'LineString', coordinates },
                properties: { summary: { distance: 1200, duration: 600 }, ascent, descent, segments },
            }],
        } });
    });
}

async function selectDesktopRoute(page) {
    await stubRouting(page);
    await page.goto('/');
    await page.locator('#layerMenuButton').click();
    await page.locator('#routingSectionToggle').click();
    await page.locator('#routeStartButton').click();
    await page.locator('#map').click({ position: { x: 400, y: 360 } });
    await page.locator('#routeDestinationButton').click();
    await page.locator('#map').click({ position: { x: 900, y: 360 } });
    await expect(page.locator('#routeDistance')).toHaveText('Distance: 1.2 km');
}

test('production build paints the route red with a white outline', async ({ page }) => {
    // Keep the real WebGL renderer and worker, but retain pixels for inspection.
    await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, options) {
            return getContext.call(this, type, type.startsWith('webgl')
                ? { ...options, preserveDrawingBuffer: true }
                : options);
        };
    });
    await selectDesktopRoute(page);

    // Sample the canvas between the endpoint markers: red center, white casing,
    // and the dark tile outside the casing. DOM markers cannot satisfy this.
    await expect.poll(() => page.locator('.maplibregl-canvas').evaluate(canvas => {
        const copy = document.createElement('canvas');
        copy.width = canvas.width;
        copy.height = canvas.height;
        const context = copy.getContext('2d');
        context.drawImage(canvas, 0, 0);
        const pixel = y => Array.from(context.getImageData(650, y, 1, 1).data);
        const red = ([r, g, b, a]) => Math.abs(r - 220) < 3 && Math.abs(g - 48) < 3 && Math.abs(b - 48) < 3 && a === 255;
        const white = ([r, g, b, a]) => r > 230 && g > 230 && b > 230 && a === 255;
        return red(pixel(360)) && white(pixel(356)) && white(pixel(364))
            && !white(pixel(352)) && !white(pixel(368));
    }), { message: 'the map canvas should contain the red route and its white outline' }).toBe(true);
});

test('the location dot stays above the route line', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'geolocation', {
            value: {
                watchPosition: (onPosition) => {
                    window.sendFix = coords => onPosition({ coords, timestamp: Date.now() });
                    return 1;
                },
                clearWatch: () => {}
            }
        });
    });
    await stubRouting(page);
    await page.goto('/');
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await page.locator('#mapLocationToggleButton').click();
    await page.evaluate(() => window.sendFix({ longitude: 14.268, latitude: 46.59, accuracy: 10 }));

    // The first fix centers the map, so this route runs straight through the location.
    await page.locator('#layerMenuButton').click();
    await page.locator('#routingSectionToggle').click();
    await page.locator('#routeStartButton').click();
    await page.locator('#map').click({ position: { x: 400, y: 360 } });
    await page.locator('#routeDestinationButton').click();
    await page.locator('#map').click({ position: { x: 880, y: 360 } });
    await expect(page.locator('#routeDistance')).toHaveText('Distance: 1.2 km');

    await expect(async () => {
        // Only the dot and the route beside it, inside the accuracy circle's green outline.
        const screenshot = await page.screenshot({ clip: { x: 600, y: 320, width: 80, height: 80 } });
        const pixels = await page.evaluate(async (base64) => {
            const image = new Image();
            image.src = `data:image/png;base64,${base64}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const { data } = context.getImageData(0, 0, image.width, image.height);
            const count = { dot: 0, route: 0 };
            for (let index = 0; index < data.length; index += 4) {
                const [red, green, blue] = data.slice(index, index + 3);
                if (red < 50 && green > 140 && blue > 100 && blue < 160) count.dot += 1;
                if (red > 140 && green < 80 && blue < 80) count.route += 1;
            }
            return count;
        }, screenshot.toString('base64'));
        expect(pixels.route).toBeGreaterThan(200);
        // About 164 pixels of the dot are visible; a route line on top would leave about 32.
        expect(pixels.dot).toBeGreaterThan(120);
    }).toPass({ timeout: 15_000 });
    await page.screenshot({ path: 'test-results/location-above-route.png' });
});

test('desktop hiking guide opens with the keyboard and restores focus', async ({ page }) => {
    await selectDesktopRoute(page);
    const help = page.getByRole('region', { name: 'Route summary' }).getByRole('link', { name: 'DIN 33466' });
    const guide = page.getByRole('dialog', { name: 'Hiking time and difficulty' });
    await help.focus();
    await page.keyboard.press('Enter');
    await expect(guide.getByRole('button', { name: 'Close hiking guide' })).toBeFocused();
    await expect(guide.getByRole('heading', { name: 'SAC hiking grades' })).toBeVisible();
    const bounds = await guide.boundingBox();
    expect(bounds.x + bounds.width / 2).toBeCloseTo(page.viewportSize().width / 2, 0);
    await page.keyboard.press('Escape');
    await expect(guide).toBeHidden();
    await expect(help).toBeFocused();

    await help.click();
    await expect(guide).toBeVisible();
    await page.mouse.move(bounds.x + 30, bounds.y + 105);
    await page.mouse.down();
    await page.mouse.move(10, 10);
    await page.mouse.up();
    await expect(guide).toBeVisible();
    await page.mouse.move(10, 10);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 30, bounds.y + 105);
    await page.mouse.up();
    await expect(guide).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(guide).toBeHidden();
    await expect(help).toBeFocused();
});

test('desktop route reverses from the summary with the keyboard', async ({ page }) => {
    const original = page.waitForRequest('**/openrouteservice/v2/directions/**');
    await selectDesktopRoute(page);
    const reverse = page.getByRole('region', { name: 'Route summary' }).getByRole('button', { name: 'Reverse route' });
    const recalculation = page.waitForRequest('**/openrouteservice/v2/directions/**');
    await reverse.focus();
    await page.keyboard.press('Enter');
    const { coordinates } = (await original).postDataJSON();
    expect((await recalculation).postDataJSON().coordinates).toEqual(coordinates.reverse());
    await expect(reverse).toBeFocused();
});

test('a failed route shows a toast on the map and leaves only the pins', async ({ page }) => {
    let response = { status: 500, json: {} };
    await stubThirdPartyNetwork(page);
    await page.route('https://api.heigit.org/**', async route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/pelias/v1/reverse') {
            await route.fulfill({ json: { features: [] } });
        } else {
            await route.fulfill(response);
        }
    });
    await page.goto('/');
    const map = page.locator('#map');
    const toast = page.locator('#status');
    const summary = page.locator('#routeSummary');
    const failure = 'Could not calculate a route. Please try again.';
    const line = [[14.26, 46.59], [14.27, 46.59]];
    const answer = summaryTotals => ({ json: { features: [{
        type: 'Feature', geometry: { type: 'LineString', coordinates: line }, properties: { summary: summaryTotals }
    }] } });
    const expectFailure = async () => {
        await expect(toast).toHaveText(failure);
        await expect(toast).toHaveClass(/is-visible/);
        await expect(page.locator('#layerMenuButton')).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.route-pin')).toHaveCount(2);
        await expect(summary).toBeHidden();
    };

    // Map pick.
    await page.locator('#layerMenuButton').click();
    await page.locator('#routingSectionToggle').click();
    await page.locator('#routeStartButton').click();
    await map.click({ position: { x: 400, y: 360 } });
    await page.locator('#routeDestinationButton').click();
    await map.click({ position: { x: 700, y: 360 } });
    await expectFailure();

    // Nearby shortcut, answered with a line but no totals.
    response = answer({});
    await page.evaluate(() => { document.querySelector('#status').textContent = ''; });
    await map.click({ position: { x: 600, y: 200 } });
    await page.getByRole('button', { name: 'Route to here' }).click();
    await expectFailure();

    // Reopening Routing shows the same failure and no summary.
    await page.locator('#layerMenuButton').click();
    await page.locator('#routingSectionToggle').click();
    await expect(page.locator('#routeStatus')).toHaveText(failure);
    await expect(page.locator('#routeDistance')).toBeHidden();
    await expect(summary).toBeHidden();

    // The kept points can be retried; then a failed reversal removes the route again.
    response = answer({ distance: 1200, duration: 600 });
    await page.locator('#routeProfile').selectOption('foot-walking');
    await expect(summary).toBeVisible();
    await page.getByRole('button', { name: 'Close map controls' }).click();
    response = answer({ distance: 1200 });
    await summary.getByRole('button', { name: 'Reverse route' }).click();
    await expectFailure();
});

test.describe('mobile routing', () => {
    test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });

    test('explains the hiking estimate and keeps the route editable on a phone', async ({ page }) => {
        await stubRouting(page);
        await page.goto('/');
        const map = page.locator('#map');
        const sheet = page.getByRole('region', { name: 'Route summary' });
        const legs = sheet.locator('.route-leg');
        const editor = page.locator('#routingPanel');
        await page.locator('#layerMenuButton').tap();
        await page.locator('#routingSectionToggle').tap();
        await editor.getByRole('button', { name: 'Select start on map' }).tap();
        await map.tap({ position: { x: 65, y: 310 } });
        await editor.getByRole('button', { name: 'Select destination on map' }).tap();
        const original = page.waitForRequest('**/openrouteservice/v2/directions/**');
        await map.tap({ position: { x: 240, y: 330 } });
        await expect(sheet).toBeVisible();
        await expect(legs.first()).toBeHidden();

        const reverse = sheet.getByRole('button', { name: 'Reverse route' });
        const recalculation = page.waitForRequest('**/openrouteservice/v2/directions/**');
        await reverse.tap();
        const { coordinates } = (await original).postDataJSON();
        expect((await recalculation).postDataJSON().coordinates).toEqual(coordinates.reverse());
        await expect(sheet).toBeVisible();
        await expect(legs.first()).toBeHidden();

        const help = sheet.getByRole('link', { name: 'DIN 33466' });
        const guide = page.getByRole('dialog', { name: 'Hiking time and difficulty' });
        const closeGuide = guide.getByRole('button', { name: 'Close hiking guide' });
        await help.tap();
        await expect(guide.getByText('300 m/h', { exact: true })).toBeVisible();
        const guideBounds = await guide.boundingBox();
        expect(guideBounds.y + guideBounds.height).toBeCloseTo(720, 0);
        const lastGrade = guide.getByText('T6', { exact: true });
        await lastGrade.scrollIntoViewIfNeeded();
        await expect(lastGrade).toBeInViewport();
        await expect(closeGuide).toBeInViewport();
        const timingSource = guide.getByRole('link', { name: 'German Alpine Club timing guide' });
        const gradeSource = guide.getByRole('link', { name: /Full SAC scale/ });
        await closeGuide.focus();
        await page.keyboard.press('Tab');
        await expect(timingSource).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(gradeSource).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(timingSource).toBeFocused();
        await expect(timingSource).toBeInViewport({ ratio: 1 });
        await closeGuide.tap();
        await expect(guide).toBeHidden();
        await expect(help).toBeFocused();
        await expect(legs.first()).toBeHidden();

        await sheet.getByRole('button', { name: 'Show route details' }).tap();
        await sheet.getByRole('button', { name: /^Edit route/ }).tap();
        const editorHelp = editor.getByRole('link', { name: 'DIN 33466' });
        await editorHelp.tap();
        await expect(guide.getByText('300 m/h', { exact: true })).toBeInViewport();
        await expect(guide.getByRole('link', { name: /Full SAC scale/ })).toBeVisible();
        await closeGuide.tap();
        await expect(editorHelp).toBeFocused();
        await editor.getByRole('button', { name: 'Add another stop' }).tap();
        await map.tap({ position: { x: 145, y: 220 } });
        await expect(sheet).toBeVisible();
        await sheet.getByRole('button', { name: 'Show route details' }).tap();
        await expect(legs).toHaveText(['800 m · 26 min', '400 m · 13 min']);
        await expect(sheet.getByText('Round trip: 1 h 6 min')).toBeVisible();

        await sheet.getByRole('button', { name: /^Edit route/ }).tap();
        await expect(editor.locator('.route-leg')).toHaveText(['800 m · 26 min', '400 m · 13 min']);
        const remove = editor.getByRole('button', { name: 'Remove stop 1' });
        const bounds = await remove.boundingBox();
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
        await remove.tap();
        await expect(editor.locator('.route-leg')).toHaveText(['1.2 km · 39 min']);
        await expect(remove).toHaveCount(0);
        await expect(editor.getByRole('button', { name: 'Remove start' })).toBeVisible();
        await expect(editor.getByRole('button', { name: 'Remove destination' })).toBeVisible();
    });
});
