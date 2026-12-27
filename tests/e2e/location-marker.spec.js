import { test, expect } from '@playwright/test';
import { openMenuSection, stubThirdPartyNetwork } from './support/network.js';

test.use({ reducedMotion: 'reduce', viewport: { width: 800, height: 600 } });

test.beforeEach(async ({ page }) => {
    await stubThirdPartyNetwork(page);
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
    await page.goto('/');
});

function sendEastboundFix(page) {
    return page.evaluate(() => window.sendFix({
        longitude: 14.268, latitude: 46.59, accuracy: 12, heading: 90, speed: 1.4
    }));
}

// The map instance is not exposed, so measure the marker's pixels around the map center.
async function measureMarker(page) {
    const size = 100;
    const screenshot = await page.screenshot({
        clip: { x: 400 - size / 2, y: 300 - size / 2, width: size, height: size }
    });
    return page.evaluate(async ({ base64, size }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, size, size);
        const marker = { dot: 0, arrowEast: 0, arrowElsewhere: 0 };
        for (let index = 0; index < data.length; index += 4) {
            const [red, green, blue] = data.slice(index, index + 3);
            const x = (index / 4) % size - size / 2;
            const y = Math.floor(index / 4 / size) - size / 2;
            const distance = Math.hypot(x, y);
            if (distance < 8 && green > 120 && red < 70) marker.dot += 1;
            // Beyond the dot's dark edge, only the arrowhead is this dark.
            if (distance > 16 && red < 40 && green < 50 && blue < 55) {
                marker[x > Math.abs(y) ? 'arrowEast' : 'arrowElsewhere'] += 1;
            }
        }
        // 49 px from the location: tinted while the 12 m accuracy circle is larger than that on screen.
        marker.surroundings = [...context.getImageData(15, 85, 1, 1).data].join();
        return marker;
    }, { base64: screenshot.toString('base64'), size });
}

async function expectMarker(page) {
    await expect(async () => {
        const marker = await measureMarker(page);
        expect(marker.dot).toBeGreaterThan(150);
        expect(marker.arrowEast).toBeGreaterThan(100);
        expect(marker.arrowElsewhere).toBe(0);
    }).toPass({ timeout: 15_000 });
    return measureMarker(page);
}

test('the location dot and arrow keep their size across zoom levels and return after base map switches', async ({ page }) => {
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    await page.locator('#mapLocationToggleButton').click();
    await sendEastboundFix(page);
    const closeUp = await expectMarker(page);

    for (let step = 0; step < 6; step += 1) {
        await page.locator('.maplibregl-canvas').press('-');
        await page.waitForTimeout(100);
    }
    await sendEastboundFix(page);
    const zoomedOut = await expectMarker(page);
    // The accuracy circle shrank, so the map really did zoom out.
    expect(zoomedOut.surroundings).not.toBe(closeUp.surroundings);
    expect(Math.abs(zoomedOut.dot - closeUp.dot)).toBeLessThan(20);
    expect(Math.abs(zoomedOut.arrowEast - closeUp.arrowEast)).toBeLessThan(20);

    // Each switch discards the marker's layers and image. End on the plain light style for measuring.
    for (const [name, key] of [['OpenStreetMap', 'osm'], ['OpenFreeMap Liberty', 'openfreemap']]) {
        await openMenuSection(page, 'Map style');
        await page.getByRole('radio', { name: new RegExp(`^${name}`) }).click();
        await expect.poll(() => page.evaluate(() => localStorage.getItem('maphop-base-layer'))).toBe(key);
        await expect(page.locator('#layerMenuButton')).toHaveAttribute('aria-expanded', 'false');
    }
    await sendEastboundFix(page);
    await expectMarker(page);
});
