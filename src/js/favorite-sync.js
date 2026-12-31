// Adds every created record to `uploads` (remote ID to local ID), so a failure part-way
// still tells the caller what was uploaded.
async function uploadMissingFavorites({ cloudStore, localStore, userId, favorites, uploads }) {
    for (const favorite of favorites) {
        if (favorite.pocketBaseId) {
            continue;
        }

        if (!cloudStore.isSignedInAs(userId)) {
            break;
        }

        const { record } = await cloudStore.saveFavorite(favorite);
        if (record?.id) {
            uploads.set(record.id, favorite.id);
            await localStore.updateFavoritePocketBaseId(favorite.id, record.id);
        }
    }
}

// A favorite deleted while its upload was in flight had no remote ID to delete yet.
// Best effort: the sync outcome is already decided.
async function deleteAbandonedUploads(cloudStore, userId, pocketBaseIds) {
    for (const pocketBaseId of pocketBaseIds) {
        if (!cloudStore.isSignedInAs(userId)) {
            return;
        }

        try {
            await cloudStore.deleteFavorite(pocketBaseId);
        } catch (error) {
            console.error("Unable to delete an abandoned favorite upload.", error);
        }
    }
}

// Without a reconcile result, the local rows show which uploads were abandoned.
async function cleanUpFailedSync({ cloudStore, localStore, userId, uploads }) {
    if (uploads.size === 0) {
        return;
    }

    try {
        const rows = await localStore.readFavorites();
        const abandonedIds = [...uploads]
            .filter(([pocketBaseId, id]) => !rows.some((row) => row.id === id || row.pocketBaseId === pocketBaseId))
            .map(([pocketBaseId]) => pocketBaseId);
        await deleteAbandonedUploads(cloudStore, userId, abandonedIds);
    } catch (error) {
        console.error("Unable to check for abandoned favorite uploads.", error);
    }
}

function getPocketBaseIds(favorites) {
    return favorites.map(({ pocketBaseId }) => pocketBaseId).filter(Boolean);
}

async function runSync({ cloudStore, localStore, userId, uploads }) {
    const favorites = await localStore.readFavorites();
    await uploadMissingFavorites({ cloudStore, localStore, userId, favorites, uploads });
    const incomplete = { completed: false, uploadedCount: uploads.size };

    // IDs known before the list request separate a later save (keep) from a remote
    // deletion (drop), and a local deletion (drop) from a new remote favorite (add).
    // Reading again after the uploads adds saves another tab made meanwhile.
    const knownPocketBaseIds = new Set([
        ...getPocketBaseIds(favorites),
        ...uploads.keys(),
        ...getPocketBaseIds(await localStore.readFavorites())
    ]);

    if (!cloudStore.isSignedInAs(userId)) {
        return incomplete;
    }

    const remoteFavorites = await cloudStore.readFavorites();
    const result = await localStore.reconcileFavorites(remoteFavorites, {
        knownPocketBaseIds,
        canReplace: () => cloudStore.isSignedInAs(userId)
    });

    if (!result) {
        return incomplete;
    }

    await deleteAbandonedUploads(
        cloudStore,
        userId,
        result.locallyDeletedIds.filter((pocketBaseId) => uploads.has(pocketBaseId))
    );

    return {
        completed: true,
        uploadedCount: uploads.size,
        syncedCount: remoteFavorites.length - result.locallyDeletedIds.length,
        pendingCount: result.pendingCount
    };
}

// Uploads local favorites, then reconciles the local rows with the remote list.
// Resolves with `completed: false`, without replacing local rows, when `userId`
// does not stay signed in throughout.
export async function syncFavorites({ cloudStore, localStore, userId }) {
    const uploads = new Map();
    try {
        return await runSync({ cloudStore, localStore, userId, uploads });
    } catch (error) {
        await cleanUpFailedSync({ cloudStore, localStore, userId, uploads });
        throw error;
    }
}
