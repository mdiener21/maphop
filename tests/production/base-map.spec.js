import { expect, test } from '@playwright/test';
import { openMenuSection, stubThirdPartyNetwork } from '../e2e/support/network.js';

test('the built gallery resolves every preview symbol from the local sprite', async ({ page }) => {
    await stubThirdPartyNetwork(page);
    await page.goto('/');
    await openMenuSection(page, 'Map style');
    const options = page.getByRole('radiogroup', { name: 'Base maps' }).getByRole('radio');
    const previews = options.locator('svg use');
    const count = await options.count();
    expect([11, 13]).toContain(count);
    await expect(previews).toHaveCount(count);
    await expect.poll(() => previews.evaluateAll(nodes => nodes.every(node => {
        const url = new URL(node.getAttribute('href'), location.href);
        return url.origin === location.origin && node.getBBox().width > 0;
    }))).toBe(true);
});
