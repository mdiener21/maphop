import { test, expect } from '@playwright/test';

const corsHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*, authorization',
    'access-control-allow-methods': '*'
};

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'none' })}.${encode({ exp: 4102444800 })}.test`;

// Answers PocketBase locally and holds the favorites list until `releaseList()`.
async function stubPocketBase(context) {
    let releaseList;
    const listReleased = new Promise(resolve => { releaseList = resolve; });

    await context.route(url => url.protocol === 'https:', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.hostname !== 'pb.kanvana.com') {
            await route.abort();
        } else if (request.method() === 'OPTIONS') {
            await route.fulfill({ status: 204, headers: corsHeaders });
        } else if (url.pathname.endsWith('/auth-with-password')) {
            await route.fulfill({ headers: corsHeaders, json: { token, record: { id: 'user-1', collectionName: 'users' } } });
        } else if (request.method() === 'GET' && url.pathname.endsWith('/maphop_favourites/records')) {
            await listReleased;
            await route.fulfill({ headers: corsHeaders, json: { page: 1, perPage: 1000, totalItems: 0, totalPages: 0, items: [] } });
        } else {
            await route.abort();
        }
    });

    return { releaseList };
}

async function openSettings(context) {
    const page = await context.newPage();
    await page.goto('/settings.html');
    await expect(page.locator('#favoritesCount')).toHaveText('0');
    return page;
}

async function signInUntilListRequest(page) {
    await page.locator('#pocketBaseEmailInput').fill('user@example.com');
    await page.locator('#pocketBasePasswordInput').fill('password');
    const listRequest = page.waitForRequest(request =>
        request.method() === 'GET' && request.url().includes('/maphop_favourites/records'));
    await page.locator('#pocketBaseAuthButton').click();
    await listRequest;
}

async function importFavorite(page) {
    await page.locator('#importFavoritesInput').setInputFiles({
        name: 'favorites.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify([{ name: 'Imported', longitude: 14.3, latitude: 46.6 }]))
    });
    await expect(page.locator('#settingsStatus')).toHaveText('Imported 1 favorites.');
}

test('a favorite imported in another tab during sign-in survives the sync', async ({ context }) => {
    const { releaseList } = await stubPocketBase(context);
    const settings = await openSettings(context);
    const otherTab = await openSettings(context);

    await signInUntilListRequest(settings);
    await importFavorite(otherTab);
    releaseList();

    await expect(settings.locator('#settingsStatus')).toContainText('Kept 1 favorites that are not backed up yet');
    await expect(settings.locator('#favoritesCount')).toHaveText('1');
    await settings.reload();
    await expect(settings.locator('#favoritesCount')).toHaveText('1');
});

test('logging out in another tab during sign-in leaves local favorites in place', async ({ context }) => {
    const { releaseList } = await stubPocketBase(context);
    const settings = await openSettings(context);
    const otherTab = await openSettings(context);

    await signInUntilListRequest(settings);
    await importFavorite(otherTab);
    await otherTab.locator('#pocketBaseLogoutButton').click();
    releaseList();

    await expect(settings.locator('#settingsStatus')).toContainText('Favorite sync did not finish');
    await expect(settings.locator('#pocketBaseAuthState')).toHaveText('Signed out');
    await expect(settings.locator('#favoritesCount')).toHaveText('1');
});
