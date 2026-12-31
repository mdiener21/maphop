import PocketBase from "pocketbase";

const pocketBaseUrl = "https://pb.kanvana.com";
const favoriteCollectionName = "maphop_favourites";
const userCollectionName = "users";
const deviceIdStorageKey = "maphop-pocketbase-device-id";

function createDeviceId(cryptoApi = globalThis.crypto) {
    if (cryptoApi?.randomUUID) {
        return cryptoApi.randomUUID();
    }

    return "device-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

export function getOrCreateDeviceId(storage = globalThis.localStorage, cryptoApi = globalThis.crypto) {
    const existingDeviceId = storage.getItem(deviceIdStorageKey);
    if (existingDeviceId) {
        return existingDeviceId;
    }

    const deviceId = createDeviceId(cryptoApi);
    storage.setItem(deviceIdStorageKey, deviceId);
    return deviceId;
}

export function createPocketBaseFavoriteBody(favorite, deviceId, userId) {
    const body = {
        name: favorite.name,
        user: userId,
        deviceId,
        geom: {
            lon: favorite.longitude,
            lat: favorite.latitude
        },
        deleted: false
    };

    if (!Number.isFinite(favorite.elevationMeters)) {
        return body;
    }

    body.elevation = favorite.elevationMeters;

    if (typeof favorite.elevationSource === "string") {
        body.elevation_source = favorite.elevationSource;
    }

    if (Number.isFinite(favorite.elevationAccuracyMeters)) {
        body.elevation_accuracy = favorite.elevationAccuracyMeters;
    }

    return body;
}

function mapPocketBaseFavorite(record) {
    const favorite = {
        name: record.name,
        longitude: record.geom?.lon,
        latitude: record.geom?.lat,
        createdAt: Date.parse(record.created),
        pocketBaseId: record.id
    };

    if (Number.isFinite(record.elevation)) {
        favorite.elevationMeters = record.elevation;
    }

    if (typeof record.elevation_source === "string") {
        favorite.elevationSource = record.elevation_source;
    }

    if (Number.isFinite(record.elevation_accuracy)) {
        favorite.elevationAccuracyMeters = record.elevation_accuracy;
    }

    return favorite;
}

export function createFavoriteCloudStore({
    client = new PocketBase(pocketBaseUrl),
    storage = globalThis.localStorage,
    cryptoApi = globalThis.crypto
} = {}) {
    function getDeviceId() {
        return storage.getItem(deviceIdStorageKey);
    }

    function isAuthenticated() {
        return client.authStore.isValid;
    }

    function isSignedInAs(userId) {
        return Boolean(userId) && isAuthenticated() && client.authStore.record?.id === userId;
    }

    async function authenticate(email, password) {
        const authData = await client.collection(userCollectionName).authWithPassword(email, password);
        const deviceId = getOrCreateDeviceId(storage, cryptoApi);
        return { authData, deviceId };
    }

    function logout() {
        client.authStore.clear();
    }

    async function saveFavorite(favorite) {
        if (!isAuthenticated()) {
            return { skipped: true };
        }

        const deviceId = getOrCreateDeviceId(storage, cryptoApi);
        const body = createPocketBaseFavoriteBody(favorite, deviceId, client.authStore.record?.id);
        const record = await client.collection(favoriteCollectionName).create(body);
        return { skipped: false, record };
    }

    async function deleteFavorite(pocketBaseId) {
        if (!isAuthenticated() || !pocketBaseId) {
            return { skipped: true };
        }

        await client.collection(favoriteCollectionName).delete(pocketBaseId);
        return { skipped: false };
    }

    async function readFavorites() {
        if (!isAuthenticated()) {
            throw new Error("Sign in to read remote favorites.");
        }

        const records = await client.collection(favoriteCollectionName).getFullList({
            filter: "deleted = false",
            sort: "-created"
        });

        return records.map(mapPocketBaseFavorite);
    }

    return {
        authenticate,
        deleteFavorite,
        getDeviceId,
        isAuthenticated,
        isSignedInAs,
        logout,
        readFavorites,
        saveFavorite
    };
}
