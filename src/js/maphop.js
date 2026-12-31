import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { Protocol as PmtilesProtocol } from "pmtiles";
import { version } from "../../package.json";
import { createFavoriteCloudStore } from "./favorite-cloud-store.js";
import { LocationTracker, locationBottomLayerId } from "./location-tracker.js";
import { createAttributionController } from "./map/attribution-controller.js";
import { createBaseLayerController, loadBaseLayerPreference } from "./map/base-layer-controller.js";
import { baseMapConfigs } from "./map/base-map-registry.js";
import { getMapPageDom } from "./map/dom.js";
import { createFavoritesOverlay, createPinImageData } from "./map/favorites-overlay.js";
import { createFavoritesPanel } from "./map/favorites-panel.js";
import { createHikingTimeGuideController } from "./map/hiking-time-guide.js";
import { createInstallPromptController } from "./map/install-prompt-controller.js";
import { createMenuController } from "./map/menu-controller.js";
import { createPlaceSearchController } from "./map/place-search-controller.js";
import { createRoutingController } from "./map/routing-controller.js";
import { registerScopedServiceWorker } from "./map/service-worker.js";
import { parseSharedLocationFromUrl } from "./map/share-location.js";
import { createStatusToast } from "./map/status-toast.js";
import { createTerrainController } from "./map/terrain-controller.js";

const fallbackBaseLayerKey = "openfreemap";
const defaultCenter = [14.268, 46.59026];
const defaultZoom = 15;
const openRouteServiceApiKey = import.meta.env.VITE_OPENROUTESERVICE_API_KEY ?? "";
const sharedLocation = parseSharedLocationFromUrl();

const dom = getMapPageDom();

if (dom.appVersionElement) {
    dom.appVersionElement.textContent = `version ${version}`;
}

// Bundle the worker and its imports; MapLibre's default sibling URL is absent in dist.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

const pmtilesProtocol = new PmtilesProtocol();
maplibregl.addProtocol("pmtiles", pmtilesProtocol.tile);

const initialBaseLayerKey =
    loadBaseLayerPreference(Object.keys(baseMapConfigs)) ?? fallbackBaseLayerKey;

const map = new maplibregl.Map({
    style: baseMapConfigs[initialBaseLayerKey].style,
    center: sharedLocation?.center ?? defaultCenter,
    zoom: sharedLocation?.zoom ?? defaultZoom,
    container: "map",
    attributionControl: false,
    maxPitch: 85
});

const setStatus = createStatusToast(dom.statusElement);

function setTrackingState(active) {
    dom.locateButton.dataset.state = active ? "active" : "idle";
    dom.locationToggleLabel.textContent = active ? "On" : "Off";
    dom.mapLocationToggleButton.dataset.state = active ? "active" : "idle";
    dom.mapLocationToggleButton.setAttribute("aria-pressed", String(active));
    dom.mapLocationToggleButton.setAttribute(
        "aria-label",
        active ? "Hide my location" : "Show my location"
    );

    if (!active) {
        dom.reCenterButton.hidden = true;
    }
}

const tracker = new LocationTracker(map, {
    onStatus: setStatus,
    onTrackingStateChange: setTrackingState
});

function pauseLocationFollowing() {
    if (tracker.isActive && tracker.following) {
        tracker.following = false;
        dom.reCenterButton.hidden = false;
    }
}

const menuController = createMenuController({
    menuShell: dom.menuShell,
    layerMenuButton: dom.layerMenuButton,
    menuCloseButton: dom.menuCloseButton,
    menuSectionToggleElements: dom.menuSectionToggleElements
});

const attributionController = createAttributionController({
    attributionText: dom.attributionText,
    baseMapConfigs
});
map.on("sourcedata", attributionController.onSourceData);

let searchPinVisible = false;

function refreshAttribution() {
    attributionController.update(baseLayerController.activeKey, terrainController.isActive, searchPinVisible);
}

const terrainController = createTerrainController({
    map,
    terrainButton: dom.terrainButton,
    terrainToggleLabel: dom.terrainToggleLabel,
    onStatus: setStatus,
    onStateChange: refreshAttribution
});

const favoritesOverlay = createFavoritesOverlay(map);
const placeSearchController = createPlaceSearchController({
    map,
    maplibregl,
    apiKey: openRouteServiceApiKey,
    ...dom.placeSearch,
    nearby: dom.nearbyPlaces,
    canInspectMap: (event) => !routingController.isSelecting && !favoritesPanel.isSelecting
        && !favoritesOverlay.hasPinAt(event.point),
    canRouteTo: () => routingController.hasStart,
    onRoute: (type, coordinate) => routingController.setPoint(type, coordinate),
    onMenuClose: () => menuController.close(),
    onSelect: () => {
        pauseLocationFollowing();
        searchPinVisible = true;
        refreshAttribution();
    },
    onClear: () => {
        searchPinVisible = false;
        refreshAttribution();
    }
});
const favoriteCloudStore = createFavoriteCloudStore();
const routingController = createRoutingController({
    map,
    maplibregl,
    apiKey: openRouteServiceApiKey,
    panel: dom.routingPanel,
    summary: dom.routeSummary,
    beforeLayerId: locationBottomLayerId,
    isMenuOpen: () => menuController.isOpen,
    onMenuClose: () => menuController.setOpen(false),
    onMenuOpen: () => window.setTimeout(() => {
        menuController.setOpen(true);
        menuController.setSectionExpanded(dom.routingSectionToggle, true);
        routingController.open();
    }),
    // Only one map selection owns the next tap; see favoritesPanel below.
    onSelectionStart: () => favoritesPanel.cancelSelection(),
    onStatus: setStatus
});

const favoritesPanel = createFavoritesPanel({
    map,
    favoritesList: dom.favoritesList,
    favoritesEmpty: dom.favoritesEmpty,
    onStatus: setStatus,
    onMenuClose: () => menuController.setOpen(false),
    onSelectionStart: () => routingController.cancelSelection(),
    overlay: favoritesOverlay,
    selectionOverlay: dom.favoriteSelectionOverlay,
    cancelSelectionButton: dom.cancelFavoriteSelectionButton,
    confirmSelectionButton: dom.confirmFavoriteSelectionButton,
    favoriteNameModalBackdrop: dom.favoriteNameModalBackdrop,
    favoriteNameForm: dom.favoriteNameForm,
    favoriteNameInput: dom.favoriteNameInput,
    cancelFavoriteNameButton: dom.cancelFavoriteNameButton,
    cloudStore: favoriteCloudStore,
    getDeviceElevationFix: () => tracker.lastElevationFix
});

const baseLayerController = createBaseLayerController({
    map,
    baseMapConfigs,
    layerMenuButton: dom.layerMenuButton,
    layerOptionElements: dom.layerOptionElements,
    activeLayerLabel: dom.activeLayerLabel,
    initialActiveKey: initialBaseLayerKey,
    onStatus: setStatus,
    onStyleReady: restoreMapOverlays,
    onActiveLayerChanged: refreshAttribution,
    onMenuClose: () => {
        if (dom.mapsSectionToggle.getAttribute("aria-expanded") === "true") menuController.close();
    }
});

// Style loads discard custom sources/layers; re-add them in a fixed order.
function restoreMapOverlays() {
    terrainController.ensureAfterStyleLoad();
    tracker.ensureOverlayAfterStyleLoad();
    favoritesOverlay.ensureAfterStyleLoad();
    routingController.ensureAfterStyleLoad();
}

const installPromptController = createInstallPromptController({
    installBanner: dom.installBanner,
    installButton: dom.installButton,
    installDismiss: dom.installDismiss,
    menuInstallButton: dom.menuInstallButton,
    menuInstallNote: dom.menuInstallNote,
    iosBanner: dom.iosBanner,
    iosDismiss: dom.iosDismiss
});

dom.terrainButton.addEventListener("click", () => {
    terrainController.toggle();
});

function toggleLocationTracking() {
    if (tracker.isActive) {
        tracker.clearLocation();
        tracker.stop("Location hidden.");
        return;
    }

    tracker.start();
}

dom.locateButton.addEventListener("click", toggleLocationTracking);
dom.mapLocationToggleButton.addEventListener("click", toggleLocationTracking);

dom.layerMenuButton.addEventListener("click", (event) => {
    event.stopPropagation();
    menuController.toggle();
});

dom.menuCloseButton.addEventListener("click", () => {
    menuController.close();
});

dom.layerMenu.addEventListener("click", (event) => {
    event.stopPropagation();
});

dom.menuSectionToggleElements.forEach((toggleElement) => {
    toggleElement.addEventListener("click", () => {
        const isExpanded = toggleElement.getAttribute("aria-expanded") !== "true";
        menuController.setSectionExpanded(toggleElement, isExpanded);
        if (toggleElement === dom.routingSectionToggle && isExpanded) {
            placeSearchController.dismissNearby();
            routingController.open();
        }
    });
});

dom.layerOptionElements.forEach((element) => {
    element.addEventListener("click", () => {
        baseLayerController.setBaseLayer(element.dataset.layerKey);
    });
});

dom.saveFavoriteButton.addEventListener("click", () => {
    placeSearchController.dismissNearby();
    favoritesPanel.startFavoriteSelection();
});

dom.reCenterButton.addEventListener("click", () => {
    tracker.recenterOnLocation();
    dom.reCenterButton.hidden = true;
});

dom.compassButton.addEventListener("click", () => {
    map.easeTo({ bearing: 0, duration: 400 });
});

map.on("rotate", () => {
    const bearing = map.getBearing();
    if (Math.abs(bearing) < 0.5) {
        dom.compassButton.hidden = true;
        return;
    }

    dom.compassButton.hidden = false;
    dom.compassNeedle.style.transform = `rotate(${-bearing}deg)`;
});

map.on("movestart", (event) => {
    if (event.originalEvent && tracker.lastLngLat) pauseLocationFollowing();
});

map.on("wheel", (event) => {
    // A standalone wheel event can start a zoom without an originalEvent on movestart.
    if (!event.defaultPrevented && tracker.lastLngLat) pauseLocationFollowing();
});

["pointerdown", "touchstart", "wheel", "keydown"].forEach((eventName) => {
    document.addEventListener(eventName, () => tracker.registerActivity(), { passive: true });
});

// Location stays on-device and is dropped as soon as the page is hidden.
function stopTrackingInBackground() {
    if (tracker.isActive) {
        tracker.clearLocation();
        tracker.stop();
    }
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stopTrackingInBackground();
});

window.addEventListener("pagehide", stopTrackingInBackground);

document.addEventListener("click", (event) => {
    if (!dom.menuShell.contains(event.target)) menuController.close();
});

registerScopedServiceWorker();
installPromptController.init();
menuController.initializeSections();
createHikingTimeGuideController({
    ...dom.hikingTimeGuide,
    durationFields: [dom.routingPanel.duration, dom.routeSummary.duration]
}).init();

let sharedLocationMarker = null;

function dismissSharedLocation() {
    sharedLocationMarker?.remove();
    sharedLocationMarker = null;
    dom.sharedLocationBanner.hidden = true;
}

dom.dismissSharedLocationButton?.addEventListener("click", () => {
    dismissSharedLocation();
});

dom.addSharedToFavoritesButton?.addEventListener("click", () => {
    dismissSharedLocation();
    favoritesPanel.promptFavoriteNameAt({
        longitude: sharedLocation.center[0],
        latitude: sharedLocation.center[1]
    });
});

// Saved places must be listed even if the map style never loads; the overlay keeps
// them and draws their pins once the style is ready.
favoritesPanel.loadFavorites();

map.on("load", () => {
    restoreMapOverlays();
    favoritesOverlay.initToggleButton(dom.showFavoritesOnMapButton, dom.showFavoritesOnMapLabel);
    baseLayerController.updateLayerOptionState();
    refreshAttribution();

    if (sharedLocation) {
        const blobUrl = createPinImageData();
        const pinImg = new Image(31, 42);
        pinImg.onload = () => {
            URL.revokeObjectURL(blobUrl);
            sharedLocationMarker = new maplibregl.Marker({ element: pinImg, anchor: "bottom" })
                .setLngLat(sharedLocation.center)
                .addTo(map);
        };
        pinImg.src = blobUrl;
        dom.sharedLocationBanner.hidden = false;
    }
});
