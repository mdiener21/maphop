const baseStyleLoadTimeoutMs = 12000;
const LAST_BASE_LAYER_KEY = "maphop-base-layer";

export function saveBaseLayerPreference(key) {
    try {
        localStorage.setItem(LAST_BASE_LAYER_KEY, key);
    } catch {
        // localStorage unavailable (e.g. private browsing quota) — silently continue
    }
}

export function loadBaseLayerPreference(validKeys) {
    try {
        const saved = localStorage.getItem(LAST_BASE_LAYER_KEY);
        return (saved && validKeys.includes(saved)) ? saved : null;
    } catch {
        return null;
    }
}

function applyBaseStyle(map, style) {
    return new Promise((resolve, reject) => {
        let settled = false;

        const cleanup = () => {
            window.clearTimeout(timeoutId);
            map.off("style.load", onStyleLoad);
            map.off("error", onError);
        };

        const onStyleLoad = () => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            resolve();
        };

        const onError = (event) => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            reject(event?.error || new Error("Map style failed to load."));
        };

        const timeoutId = window.setTimeout(() => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            reject(new Error("Timed out loading the selected base map."));
        }, baseStyleLoadTimeoutMs);

        map.on("style.load", onStyleLoad);
        map.on("error", onError);
        try {
            map.setStyle(style);
        } catch (error) {
            onError({ error });
        }
    });
}

export function createBaseLayerController({
    map,
    baseMapConfigs,
    layerMenuButton,
    activeLayerLabel,
    layerOptionElements,
    initialActiveKey,
    onStatus,
    onStyleReady,
    onActiveLayerChanged,
    onMenuClose
}) {
    let activeBaseLayerKey = initialActiveKey;
    let pendingKey = null;

    function updateLayerOptionState() {
        activeLayerLabel.textContent = baseMapConfigs[activeBaseLayerKey].label;
        layerMenuButton.disabled = pendingKey !== null;
        layerOptionElements.forEach((element) => {
            const key = element.dataset.layerKey;
            const isAvailable = Boolean(baseMapConfigs[key]);
            const isActive = isAvailable && key === activeBaseLayerKey;
            element.hidden = !isAvailable;
            element.disabled = !isAvailable;
            element.dataset.active = String(isActive);
            element.setAttribute("aria-checked", String(isActive));
            // Keep the focused choice focusable while the switch is in progress.
            if (pendingKey !== null) element.setAttribute("aria-disabled", "true");
            else element.removeAttribute("aria-disabled");
            if (key === pendingKey) element.setAttribute("aria-busy", "true");
            else element.removeAttribute("aria-busy");
        });
    }

    updateLayerOptionState();

    async function setBaseLayer(key) {
        if (pendingKey !== null) return;
        if (!baseMapConfigs[key] || key === activeBaseLayerKey) {
            onMenuClose();
            return;
        }

        pendingKey = key;
        updateLayerOptionState();
        onStatus("Loading " + baseMapConfigs[key].label + "…");

        try {
            await applyBaseStyle(map, baseMapConfigs[key].style);
            onStyleReady();
            activeBaseLayerKey = key;
            saveBaseLayerPreference(key);
        } catch (error) {
            try {
                await applyBaseStyle(map, baseMapConfigs[activeBaseLayerKey].style);
                onStyleReady();
            } catch (restoreError) {
                console.error("Unable to restore the previous base map.", restoreError);
            }

            onStatus("Unable to load " + baseMapConfigs[key].label + ".");
            console.error(error);
            return;
        } finally {
            pendingKey = null;
            updateLayerOptionState();
        }
        onActiveLayerChanged(activeBaseLayerKey);
        onMenuClose();
        onStatus("Base map switched to " + baseMapConfigs[key].label + ".");
    }

    return {
        get activeKey() {
            return activeBaseLayerKey;
        },
        setBaseLayer,
        updateLayerOptionState
    };
}
