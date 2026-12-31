# Maphop Code Map

This file is the low-context index for the codebase. Use it to find the right module before reading larger files.

## Entry Points

| Area | Entry file | Purpose |
|------|------------|---------|
| Map page | `src/js/maphop.js` | Thin bootstrap for the live map view |
| Settings page | `src/js/settings.js` | Favorites import/export page wiring |
| Legal page | `src/js/impressum.js` | Legal page interactions |
| Shared shell | `src/js/page-shell.js` | Cross-page title, version label and service worker wiring |

## Map Page Ownership

| If you need to change... | Start here |
|--------------------------|------------|
| Base map providers, labels, or attribution metadata | `src/js/map/base-map-registry.js` |
| Base map switching, rollback, or style-load timeout behavior | `src/js/map/base-layer-controller.js` |
| Base map gallery screenshots | `src/images/base-map-previews/`, refreshed with `scripts/capture-map-previews.js` |
| Terrain and hillshade lifecycle | `src/js/map/terrain-controller.js` |
| Attribution widget rendering or open/close state | `src/js/map/attribution-controller.js` |
| Menu open state or expandable sections | `src/js/map/menu-controller.js` |
| Menu place search, map-click nearby panel (incl. Route from/to here buttons, routed via injected `onRoute`), ORS forward/reverse geocoding requests, selection and search pin | `src/js/map/place-search-controller.js` |
| Favorites rendering, share/save/delete flows, or map navigation from favorites | `src/js/map/favorites-panel.js` |
| Shared location URL format and deep-link parsing | `src/js/map/share-location.js` |
| PWA install prompt and iOS install hint behavior | `src/js/map/install-prompt-controller.js` |
| Routing panel, `setPoint` shortcut for start/destination, ORS requests, route overlay/pins, route profile metadata (label, icon, timing method), the chosen route duration (DIN 33466, mountain-bike riding time, or ORS "est.") for panel and sheet, route bounds and Fit route / auto-fit per new route | `src/js/map/routing-controller.js` |
| Route Summary Sheet UI (`#routeSummary`): render, show/hide/× dismiss, expand/collapse by tap/swipe (phones only), point list, Fit route / Edit / Clear button wiring, and live height publishing (`--route-summary-height`) | `src/js/map/route-summary-sheet.js` |
| DIN 33466 hiking-time calculator (pure `estimateHikingDuration`) used by `routing-controller.js` (duration choice for the sheet and panel) | `src/js/map/hiking-time.js` |
| Routing time label and DIN 33466 help dialog interaction | `src/js/map/hiking-time-guide.js` |
| Mountain-bike riding-time calculator (pure `estimateRidingDuration`) used by `routing-controller.js` (duration choice for the sheet and panel) | `src/js/map/riding-time.js` |
| Map-page DOM element lookup | `src/js/map/dom.js` |
| Status toast behavior | `src/js/map/status-toast.js` |
| Service worker registration gate | `src/js/service-worker.js`, called by `maphop.js` and `page-shell.js` |
| Web app manifest and its icons | `src/public/manifest.webmanifest`, `src/public/images/` |
| Offline app shell: install cache, updates, offline fallback | `src/public/sw.js`; its file list and cache version are filled in at build time by `scripts/offline-shell-plugin.js` |
| Geolocation state, follow mode, idle timeout, and overlay drawing | `src/js/location-tracker.js` |
| Favorite elevation selection from device/Open-Meteo data | `src/js/favorite-elevation.js` |
| PocketBase favorite backup and device ID registration | `src/js/favorite-cloud-store.js` |

## Data and Persistence

| Concern | Module |
|--------|--------|
| IndexedDB favorites CRUD and reconciliation with the remote list | `src/js/favorite-store.js` |
| Favorites JSON export/import validation | `src/js/favorite-transfer.js` |
| Favorite elevation lookup and source-choice rules | `src/js/favorite-elevation.js` |
| PocketBase auth, device ID, and favorite backup payloads | `src/js/favorite-cloud-store.js` |
| Favorite sync at sign-in: upload, signed-in user checks, cleanup of abandoned uploads | `src/js/favorite-sync.js` |

## Tests

| Concern | Test file |
|--------|-----------|
| Attribution controller | `tests/unit/attribution-controller.test.js` |
| Base layer controller | `tests/unit/base-layer-controller.test.js` |
| Install prompt controller | `tests/unit/install-prompt-controller.test.js` |
| Menu controller | `tests/unit/menu-controller.test.js` |
| Place search controller | `tests/unit/place-search-controller.test.js` |
| Nearby-place panel and route/favorite click guards in a real browser | `tests/production/nearby-places.spec.js` |
| First offline launch and updates with the real service worker | `tests/production/offline.spec.js` |
| Routing controller and Route Summary Sheet (behaviour through `createRoutingController`) | `tests/unit/routing-controller.test.js` |
| Route Summary Sheet module (`destroy()`) | `tests/unit/route-summary-sheet.test.js` |
| Terrain controller | `tests/unit/terrain-controller.test.js` |
| Shared location URL helpers | `tests/unit/share-location.test.js` |
| Favorites store | `tests/unit/favorite-store.test.js` |
| Favorites transfer | `tests/unit/favorite-transfer.test.js` |
| Favorite elevation | `tests/unit/favorite-elevation.test.js` |
| Favorite PocketBase backup | `tests/unit/favorite-cloud-store.test.js` |
| Favorite sync at sign-in | `tests/unit/favorite-sync.test.js`, `tests/e2e/settings-sync.spec.js` |
| Location tracker | `tests/unit/location-tracker.test.js` |
| Basic browser flows | `tests/e2e/app.spec.js` |
| Favorite add / reload / delete flow | `tests/e2e/favorites.spec.js` |
| Location dot drawn above the route line in the production build | `tests/production/route-rendering.spec.js` |
| Location dot and direction arrow: constant size across zooms, restored after base map switches | `tests/e2e/location-marker.spec.js` |
| Shared location link receiver | `tests/e2e/shared-location.spec.js` |
| Base map default, persistence, gallery and style-failure revert | `tests/e2e/base-map.spec.js` |
| Base map previews in the production build | `tests/production/base-map.spec.js` |
| Settings export / import round trip and import errors | `tests/e2e/settings-transfer.spec.js` |
| E2E third-party network stubs and IndexedDB helpers | `tests/e2e/support/network.js` |

## Rules

- Keep `src/js/maphop.js` thin. New map features should usually become a module under `src/js/map/`.
- Keep provider attribution structured and DOM-rendered. Do not introduce user-controlled HTML injection.
- Update this file whenever map-page ownership moves.
