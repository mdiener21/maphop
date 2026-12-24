import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBaseLayerController, loadBaseLayerPreference } from "../../src/js/map/base-layer-controller.js";

function makeMap() {
    const listeners = new Map();

    return {
        on: vi.fn((eventName, handler) => {
            listeners.set(eventName, handler);
        }),
        off: vi.fn((eventName, handler) => {
            if (listeners.get(eventName) === handler) {
                listeners.delete(eventName);
            }
        }),
        setStyle: vi.fn(),
        trigger(eventName, payload) {
            const handler = listeners.get(eventName);
            if (handler) {
                handler(payload);
            }
        }
    };
}

function makeLayerOptionElements() {
    return ["bergfex", "osm", "outdoors"].map((key) => {
        const button = document.createElement("button");
        button.dataset.layerKey = key;
        return button;
    });
}

function makeController(overrides = {}) {
    const map = makeMap();
    const layerMenuButton = document.createElement("button");
    const activeLayerLabel = document.createElement("span");
    const layerOptionElements = makeLayerOptionElements();
    const onStatus = vi.fn();
    const onStyleReady = vi.fn();
    const onActiveLayerChanged = vi.fn();
    const onMenuClose = vi.fn();
    const baseMapConfigs = {
        bergfex: { label: "Bergfex OSM", style: { id: "bergfex-style" } },
        osm: { label: "OpenStreetMap", style: { id: "osm-style" } }
    };

    const controller = createBaseLayerController({
        map,
        baseMapConfigs,
        layerMenuButton,
        activeLayerLabel,
        layerOptionElements,
        initialActiveKey: "bergfex",
        onStatus,
        onStyleReady,
        onActiveLayerChanged,
        onMenuClose,
        ...overrides
    });

    return {
        map,
        layerMenuButton,
        activeLayerLabel,
        layerOptionElements,
        onStatus,
        onStyleReady,
        onActiveLayerChanged,
        onMenuClose,
        baseMapConfigs,
        controller
    };
}

beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("createBaseLayerController", () => {
    it("keeps the active map until one switch succeeds and re-enables the opener before closing", async () => {
        const { controller, map, layerMenuButton, activeLayerLabel, layerOptionElements, onMenuClose } = makeController();
        let canReturnFocus = false;
        onMenuClose.mockImplementation(() => { canReturnFocus = !layerMenuButton.disabled; });
        const pending = controller.setBaseLayer("osm");
        const [current, next] = layerOptionElements;
        expect(activeLayerLabel.textContent).toBe("Bergfex OSM");
        expect(current.getAttribute("aria-checked")).toBe("true");
        expect(next.getAttribute("aria-busy")).toBe("true");
        expect(localStorage.getItem("maphop-base-layer")).toBeNull();
        await controller.setBaseLayer("bergfex");
        await controller.setBaseLayer("osm");
        expect(map.setStyle).toHaveBeenCalledOnce();
        expect(onMenuClose).not.toHaveBeenCalled();

        map.trigger("style.load");
        await pending;
        expect(activeLayerLabel.textContent).toBe("OpenStreetMap");
        expect(next.hasAttribute("aria-busy")).toBe(false);
        expect(canReturnFocus).toBe(true);
        expect(localStorage.getItem("maphop-base-layer")).toBe("osm");
    });

    it("blocks re-entry during rollback and allows a retry even when rollback fails", async () => {
        const { controller, map, layerOptionElements, activeLayerLabel } = makeController();
        localStorage.setItem("maphop-base-layer", "bergfex");
        const pending = controller.setBaseLayer("osm");
        map.trigger("error");
        await Promise.resolve();
        expect(layerOptionElements[1].getAttribute("aria-busy")).toBe("true");
        await controller.setBaseLayer("osm");
        expect(map.setStyle).toHaveBeenCalledTimes(2);
        map.trigger("error");
        await pending;
        expect(activeLayerLabel.textContent).toBe("Bergfex OSM");
        expect(localStorage.getItem("maphop-base-layer")).toBe("bergfex");
        expect(layerOptionElements[1].hasAttribute("aria-disabled")).toBe(false);

        const retry = controller.setBaseLayer("osm");
        map.trigger("style.load");
        await retry;
        expect(controller.activeKey).toBe("osm");
    });

    it("ignores unavailable preferences and survives blocked storage", async () => {
        localStorage.setItem("maphop-base-layer", "outdoors");
        expect(loadBaseLayerPreference(["osm"])).toBeNull();
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
        expect(loadBaseLayerPreference(["osm"])).toBeNull();
        const { controller, map, activeLayerLabel } = makeController();
        const pending = controller.setBaseLayer("osm");
        map.trigger("style.load");
        await pending;
        expect(activeLayerLabel.textContent).toBe("OpenStreetMap");
    });

    it("hides unavailable layer options during initialization", () => {
        const { layerOptionElements } = makeController();

        expect(layerOptionElements[0].hidden).toBe(false);
        expect(layerOptionElements[1].hidden).toBe(false);
        expect(layerOptionElements[2].hidden).toBe(true);
        expect(layerOptionElements[2].disabled).toBe(true);
    });

    it("closes the menu and skips style changes when selecting the current layer", async () => {
        const { controller, map, onMenuClose } = makeController();

        await controller.setBaseLayer("bergfex");

        expect(map.setStyle).not.toHaveBeenCalled();
        expect(onMenuClose).toHaveBeenCalledOnce();
    });

    it("switches styles successfully and updates the active layer state", async () => {
        const { controller, map, layerOptionElements, onStatus, onStyleReady, onActiveLayerChanged } = makeController();

        const pending = controller.setBaseLayer("osm");
        map.trigger("style.load");
        await pending;

        expect(map.setStyle).toHaveBeenCalledWith({ id: "osm-style" });
        expect(controller.activeKey).toBe("osm");
        expect(layerOptionElements[1].dataset.active).toBe("true");
        expect(layerOptionElements[1].getAttribute("aria-checked")).toBe("true");
        expect(onStyleReady).toHaveBeenCalledOnce();
        expect(onActiveLayerChanged).toHaveBeenCalledWith("osm");
        expect(onStatus).toHaveBeenCalledWith("Base map switched to OpenStreetMap.");
    });

    it("restores the previous style after a load error", async () => {
        const { controller, map, onStatus, onStyleReady, onActiveLayerChanged } = makeController();

        const pending = controller.setBaseLayer("osm");
        map.trigger("error", { error: new Error("boom") });
        await Promise.resolve();
        map.trigger("style.load");
        await pending;

        expect(map.setStyle).toHaveBeenNthCalledWith(1, { id: "osm-style" });
        expect(map.setStyle).toHaveBeenNthCalledWith(2, { id: "bergfex-style" });
        expect(controller.activeKey).toBe("bergfex");
        expect(onStyleReady).toHaveBeenCalledOnce();
        expect(onActiveLayerChanged).not.toHaveBeenCalled();
        expect(onStatus).toHaveBeenCalledWith("Unable to load OpenStreetMap.");
    });

    it("restores the previous style after the style-load timeout expires", async () => {
        const { controller, map, onStatus } = makeController();

        const pending = controller.setBaseLayer("osm");
        vi.advanceTimersByTime(12000);
        await Promise.resolve();
        map.trigger("style.load");
        await pending;

        expect(map.setStyle).toHaveBeenNthCalledWith(1, { id: "osm-style" });
        expect(map.setStyle).toHaveBeenNthCalledWith(2, { id: "bergfex-style" });
        expect(controller.activeKey).toBe("bergfex");
        expect(onStatus).toHaveBeenCalledWith("Unable to load OpenStreetMap.");
    });
});
