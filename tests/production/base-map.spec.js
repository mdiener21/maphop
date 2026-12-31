import { expect, test } from '@playwright/test';
import { openMenuSection, stubThirdPartyNetwork } from '../e2e/support/network.js';

test('the built gallery loads a distinct local screenshot for every map style', async ({ page }) => {
    await stubThirdPartyNetwork(page);
    await page.goto('/');
    await openMenuSection(page, 'Map style');
    const options = page.getByRole('radiogroup', { name: 'Base maps' }).getByRole('radio');
    const previews = options.locator('img');
    const count = await options.count();
    expect([11, 13]).toContain(count);
    await expect(previews).toHaveCount(count);
    await expect.poll(() => previews.evaluateAll(images => images.every(image =>
        image.naturalWidth === 400 && image.naturalHeight === 176 &&
        new URL(image.currentSrc).origin === location.origin
    ))).toBe(true);
    const sources = await previews.evaluateAll(images => images.map(image => image.currentSrc));
    expect(new Set(sources).size).toBe(count);
});
