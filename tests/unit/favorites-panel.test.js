import { describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { createFavoritesPanel } from "../../src/js/map/favorites-panel.js";

function pressEscape() {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
}

function createPanel(overrides = {}) {
    const onStatus = vi.fn();
    const selectionOverlay = document.createElement("div");
    selectionOverlay.hidden = true;
    const panel = createFavoritesPanel({
        map: { getCenter: () => ({ lng: 16.37, lat: 48.21 }) },
        favoritesList: document.createElement("div"),
        favoritesEmpty: document.createElement("p"),
        onStatus,
        onMenuClose: vi.fn(),
        selectionOverlay,
        ...overrides
    });
    return { panel, onStatus };
}

describe("createFavoritesPanel Escape handling", () => {
    it("ignores Escape when no favorite flow is open and the name dialog is absent", () => {
        const { onStatus } = createPanel();
        pressEscape();
        expect(onStatus).not.toHaveBeenCalled();
    });

    it("cancels an active crosshair selection on Escape", () => {
        const { panel, onStatus } = createPanel();
        panel.startFavoriteSelection();
        onStatus.mockClear();

        pressEscape();

        expect(panel.isSelecting).toBe(false);
        expect(onStatus).toHaveBeenCalledWith("Favorite not saved.");
    });
});

describe("createFavoritesPanel map selection ownership", () => {
    it("announces the crosshair when it starts", () => {
        const onSelectionStart = vi.fn();
        const { panel } = createPanel({ onSelectionStart });
        panel.startFavoriteSelection();
        expect(onSelectionStart).toHaveBeenCalledOnce();
        panel.cancelSelection();
    });

    it("cancels the crosshair for another map selection and is a no-op otherwise", () => {
        const selectionOverlay = document.createElement("div");
        const { panel, onStatus } = createPanel({ selectionOverlay });
        panel.cancelSelection();
        expect(onStatus).not.toHaveBeenCalled();

        panel.startFavoriteSelection();
        expect(selectionOverlay.hidden).toBe(false);
        panel.cancelSelection();
        expect(panel.isSelecting).toBe(false);
        expect(selectionOverlay.hidden).toBe(true);
        expect(onStatus).toHaveBeenLastCalledWith("Favorite not saved.");
    });
});
