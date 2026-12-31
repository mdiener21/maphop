async function uploadMissingFavorites({ cloudStore, localStore, userId }) {
    const uploadedIds = new Set();

    for (const favorite of await localStore.readFavorites()) {
        if (favorite.pocketBaseId) {
            continue;
        }

        if (!cloudStore.isSignedInAs(userId)) {
            break;
        }

        const { record } = await cloudStore.saveFavorite(favorite);
        if (record?.id) {
            await localStore.updateFavoritePocketBaseId(favorite.id, record.id);
            uploadedIds.add(record.id);
        }
    }

    return uploadedIds;
}

// A favorite deleted while its upload was in flight had no remote ID to delete yet.
// Best effort: the local result is already committed.
async function deleteAbandonedUploads(cloudStore, userId, pocketBaseIds) {
    try {
        for (const pocketBaseId of pocketBaseIds) {
            if (!cloudStore.isSignedInAs(userId)) {
                return;
            }

            await cloudStore.deleteFavorite(pocketBaseId);
        }
    } catch (error) {
        console.error("Unable to delete an abandoned favorite upload.", error);
    }
}

// Uploads local favorites, then reconciles the local rows with the remote list.
// Resolves with `completed: false`, without replacing local rows, when `userId`
// does not stay signed in throughout.
export async function syncFavorites({ cloudStore, localStore, userId }) {
    const uploadedIds = await uploadMissingFavorites({ cloudStore, localStore, userId });
    const incomplete = { completed: false, uploadedCount: uploadedIds.size };

    // IDs known before the list request separate a later save (keep) from a remote
    // deletion (drop), and a local deletion (drop) from a new remote favorite (add).
    const knownPocketBaseIds = new Set(uploadedIds);
    for (const { pocketBaseId } of await localStore.readFavorites()) {
        if (pocketBaseId) {
            knownPocketBaseIds.add(pocketBaseId);
        }
    }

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
        result.locallyDeletedIds.filter((pocketBaseId) => uploadedIds.has(pocketBaseId))
    );

    return {
        completed: true,
        uploadedCount: uploadedIds.size,
        syncedCount: remoteFavorites.length - result.locallyDeletedIds.length,
        pendingCount: result.pendingCount
    };
}
