const favoriteDbName = "personal-map-db";
const favoriteStoreName = "favoriteLocations";

let favoritesDbPromise = null;

function ensureIndexedDbAvailable() {
    if (!("indexedDB" in window)) {
        throw new Error("IndexedDB is not available in this browser.");
    }
}

function getFavoritesDb() {
    ensureIndexedDbAvailable();

    if (favoritesDbPromise) {
        return favoritesDbPromise;
    }

    favoritesDbPromise = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(favoriteDbName, 1);

        request.onupgradeneeded = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains(favoriteStoreName)) {
                const store = database.createObjectStore(favoriteStoreName, {
                    keyPath: "id",
                    autoIncrement: true
                });
                store.createIndex("createdAt", "createdAt");
            }
        };

        request.onsuccess = () => {
            const database = request.result;
            database.onclose = () => {
                favoritesDbPromise = null;
            };
            database.onversionchange = () => {
                database.close();
                favoritesDbPromise = null;
            };
            resolve(database);
        };

        request.onerror = () => {
            favoritesDbPromise = null;
            reject(request.error);
        };

        request.onblocked = () => {
            favoritesDbPromise = null;
            reject(new Error("IndexedDB open request was blocked."));
        };
    });

    return favoritesDbPromise;
}

function sortFavoritesByCreatedAt(favorites) {
    return [...favorites].sort((left, right) => right.createdAt - left.createdAt);
}

function createFavoriteSignature(favorite) {
    return [
        favorite.name.trim().toLowerCase(),
        favorite.longitude.toFixed(6),
        favorite.latitude.toFixed(6)
    ].join("|");
}

export function addElevationFields(target, favorite) {
    if (!Number.isFinite(favorite?.elevationMeters)) {
        return target;
    }

    target.elevationMeters = favorite.elevationMeters;
    target.elevationSource = typeof favorite.elevationSource === "string" ? favorite.elevationSource : "unknown";

    if (Number.isFinite(favorite.elevationAccuracyMeters)) {
        target.elevationAccuracyMeters = favorite.elevationAccuracyMeters;
    }

    return target;
}

function addPocketBaseFields(target, favorite) {
    if (typeof favorite.pocketBaseId === "string" && favorite.pocketBaseId) {
        target.pocketBaseId = favorite.pocketBaseId;
    }

    return target;
}

function baseFavoriteFields(favorite) {
    return {
        name: favorite.name,
        longitude: favorite.longitude,
        latitude: favorite.latitude,
        createdAt: favorite.createdAt
    };
}

function createFavoriteRecord(favorite) {
    return addPocketBaseFields(addElevationFields({
        ...baseFavoriteFields(favorite),
        createdAt: favorite.createdAt ?? Date.now()
    }, favorite), favorite);
}

// Resolves once the readwrite transaction commits; `work` queues requests on the store.
async function writeFavorites(work) {
    const database = await getFavoritesDb();
    await new Promise((resolve, reject) => {
        const transaction = database.transaction(favoriteStoreName, "readwrite");
        const store = transaction.objectStore(favoriteStoreName);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);

        work(store);
    });
}

export function isFavoritesStorageAvailable() {
    return "indexedDB" in window;
}

export async function readFavorites() {
    const database = await getFavoritesDb();
    const favorites = await new Promise((resolve, reject) => {
        const transaction = database.transaction(favoriteStoreName, "readonly");
        const store = transaction.objectStore(favoriteStoreName);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

    return sortFavoritesByCreatedAt(favorites);
}

export async function getFavoritesForExport() {
    return (await readFavorites()).map((favorite) => addElevationFields(baseFavoriteFields(favorite), favorite));
}

export async function saveFavorite(favorite) {
    const record = createFavoriteRecord(favorite);

    await writeFavorites((store) => {
        // A sync in another tab may already have stored this backed-up favorite.
        const request = store.getAll();
        request.onsuccess = () => {
            if (!record.pocketBaseId || !request.result.some((row) => row.pocketBaseId === record.pocketBaseId)) {
                store.add(record);
            }
        };
    });
}

export async function updateFavoritePocketBaseId(id, pocketBaseId) {
    await writeFavorites((store) => {
        const request = store.get(id);
        request.onsuccess = () => {
            if (request.result) {
                store.put({ ...request.result, pocketBaseId });
            }
        };
    });
}

// Makes local rows match the remote list in one transaction, comparing against the rows
// present at that moment. `knownPocketBaseIds` are the IDs that were local before the
// list was requested. Matched rows keep their local ID, which open pages use to delete.
// Resolves with null, changing nothing, if `canReplace()` is false.
export async function reconcileFavorites(remoteFavorites, { knownPocketBaseIds, canReplace }) {
    let result = null;

    await writeFavorites((store) => {
        const request = store.getAll();
        request.onsuccess = () => {
            if (!canReplace()) {
                return;
            }

            const unmatchedRemote = new Map(remoteFavorites.map((favorite) => [favorite.pocketBaseId, favorite]));
            const locallyDeletedIds = [];
            let pendingCount = 0;

            request.result.forEach(({ id, pocketBaseId }) => {
                if (!pocketBaseId) {
                    pendingCount += 1;
                } else if (unmatchedRemote.has(pocketBaseId)) {
                    store.put({ ...createFavoriteRecord(unmatchedRemote.get(pocketBaseId)), id });
                    unmatchedRemote.delete(pocketBaseId);
                } else if (knownPocketBaseIds.has(pocketBaseId)) {
                    store.delete(id);
                }
            });

            unmatchedRemote.forEach((favorite, pocketBaseId) => {
                if (knownPocketBaseIds.has(pocketBaseId)) {
                    locallyDeletedIds.push(pocketBaseId);
                } else {
                    store.add(createFavoriteRecord(favorite));
                }
            });

            result = { locallyDeletedIds, pendingCount };
        };
    });

    return result;
}

export async function deleteFavoriteById(id) {
    await writeFavorites((store) => store.delete(id));
}

export async function importFavorites(favorites) {
    const existingFavorites = await readFavorites();
    const existingSignatures = new Set(existingFavorites.map((favorite) => createFavoriteSignature(favorite)));
    const uniqueFavorites = [];
    const queuedSignatures = new Set();

    favorites.forEach((favorite) => {
        const signature = createFavoriteSignature(favorite);
        if (existingSignatures.has(signature) || queuedSignatures.has(signature)) {
            return;
        }

        queuedSignatures.add(signature);
        uniqueFavorites.push(addPocketBaseFields(addElevationFields(baseFavoriteFields(favorite), favorite), favorite));
    });

    if (uniqueFavorites.length === 0) {
        return {
            importedCount: 0,
            skippedCount: favorites.length
        };
    }

    await writeFavorites((store) => {
        uniqueFavorites.forEach((favorite) => store.add(favorite));
    });

    return {
        importedCount: uniqueFavorites.length,
        skippedCount: favorites.length - uniqueFavorites.length
    };
}
