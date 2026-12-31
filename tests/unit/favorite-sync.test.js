import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createFavoriteCloudStore } from '../../src/js/favorite-cloud-store.js';
import { syncFavorites } from '../../src/js/favorite-sync.js';

const userId = 'user-1';
let localStore;
let remote;

const sample = (name, overrides = {}) => ({ name, longitude: 14.3, latitude: 46.6, createdAt: 1000, ...overrides });

// In-memory PocketBase client. `beforeCreate` / `beforeList` / `afterList` run
// while that request is in flight, standing in for another tab.
function createRemote() {
    const records = new Map();
    let nextId = 1;
    const fake = {
        records,
        beforeCreate: async () => {},
        beforeList: async () => {},
        afterList: async () => {},
        authStore: {
            isValid: true,
            record: { id: userId },
            clear() {
                this.isValid = false;
                this.record = null;
            }
        },
        add(name) {
            const id = `pb-${nextId++}`;
            records.set(id, { id, name, geom: { lon: 14.3, lat: 46.6 }, created: '2026-08-16 12:00:00.000Z' });
            return id;
        },
        collection: () => ({
            async create(body) {
                const id = fake.add(body.name);
                await fake.beforeCreate(id);
                return { id };
            },
            async delete(id) {
                records.delete(id);
            },
            async getFullList() {
                await fake.beforeList();
                const list = [...records.values()];
                await fake.afterList();
                return list;
            }
        })
    };
    return fake;
}

function sync() {
    const cloudStore = createFavoriteCloudStore({
        client: remote,
        storage: { getItem: () => 'device-1', setItem: () => {} }
    });
    return syncFavorites({ cloudStore, localStore, userId });
}

async function localNames() {
    return (await localStore.readFavorites()).map((favorite) => favorite.name).sort();
}

async function deleteLocal(name) {
    const favorite = (await localStore.readFavorites()).find((row) => row.name === name);
    await localStore.deleteFavoriteById(favorite.id);
}

beforeEach(async () => {
    vi.resetModules();
    global.indexedDB = new IDBFactory();
    localStore = await import('../../src/js/favorite-store.js');
    remote = createRemote();
});

describe('syncFavorites', () => {
    it('uploads unsynced favorites, pulls remote ones and drops remotely deleted ones', async () => {
        remote.add('Remote');
        await localStore.saveFavorite(sample('Unsynced'));
        await localStore.saveFavorite(sample('Deleted remotely', { pocketBaseId: 'pb-gone' }));

        const result = await sync();

        expect(result).toEqual({ completed: true, uploadedCount: 1, syncedCount: 2, pendingCount: 0 });
        expect(await localNames()).toEqual(['Remote', 'Unsynced']);
        expect([...remote.records.values()].map((record) => record.name)).toEqual(['Remote', 'Unsynced']);
    });

    it('keeps a favorite imported while the list is loading and counts it as not backed up', async () => {
        remote.afterList = () => localStore.importFavorites([sample('Imported')]);

        const result = await sync();

        expect(await localNames()).toEqual(['Imported']);
        expect(result).toMatchObject({ completed: true, pendingCount: 1 });
    });

    it('keeps a favorite another tab backed up after the list was read', async () => {
        remote.afterList = () => localStore.saveFavorite(sample('Late save', { pocketBaseId: remote.add('Late save') }));

        const result = await sync();

        expect(await localNames()).toEqual(['Late save']);
        expect(result.pendingCount).toBe(0);
    });

    it('keeps one row when another tab saves a favorite the list already contains', async () => {
        remote.beforeList = () => {
            remote.add('Saved');
        };

        await sync();
        await localStore.saveFavorite(sample('Saved', { pocketBaseId: 'pb-1' }));

        expect(await localNames()).toEqual(['Saved']);
    });

    it('does not restore a favorite deleted while the list is loading', async () => {
        await localStore.saveFavorite(sample('Deleted', { pocketBaseId: remote.add('Deleted') }));
        remote.afterList = () => deleteLocal('Deleted');

        await sync();

        expect(await localNames()).toEqual([]);
    });

    it('lets another tab finish a delete it started before the replacement', async () => {
        await localStore.saveFavorite(sample('Deleting', { pocketBaseId: remote.add('Deleting') }));
        const [{ id }] = await localStore.readFavorites();

        await sync();
        await localStore.deleteFavoriteById(id);

        expect(await localNames()).toEqual([]);
    });

    it('does not bring back a favorite deleted while it was uploading, now or at the next sign-in', async () => {
        await localStore.saveFavorite(sample('Deleted'));
        remote.beforeCreate = () => deleteLocal('Deleted');

        await sync();
        expect(await localNames()).toEqual([]);

        await sync();
        expect(await localNames()).toEqual([]);
    });

    const signOut = () => remote.authStore.clear();
    const switchUser = () => {
        remote.authStore.record = { id: 'user-2' };
    };

    it.each([
        ['sign-out during upload', 'beforeCreate', signOut],
        ['sign-out during the list request', 'afterList', signOut],
        ['a user switch during upload', 'beforeCreate', switchUser],
        ['a user switch during the list request', 'afterList', switchUser]
    ])('leaves local favorites in place after %s', async (_label, hook, change) => {
        await localStore.saveFavorite(sample('A'));
        await localStore.saveFavorite(sample('B', { pocketBaseId: 'pb-b' }));
        remote[hook] = change;

        const result = await sync();

        expect(await localNames()).toEqual(['A', 'B']);
        expect(result.completed).toBe(false);
    });

    it('stops uploading to an account that signs in during the sync', async () => {
        await localStore.saveFavorite(sample('A'));
        await localStore.saveFavorite(sample('B'));
        remote.beforeCreate = switchUser;

        await sync();

        expect(remote.records.size).toBe(1);
    });
});
