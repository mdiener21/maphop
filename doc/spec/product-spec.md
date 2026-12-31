# Product Spec: Maphop

**v1.16 · 2026-11-09 · Status: Active**

Local-first, privacy-first PWA map viewer. No accounts required; optional PocketBase sign-in can back up favorites to a user-controlled backend.

**Rule:** Update this spec and `CHANGELOG.md` together whenever shipped behavior, architecture, UX, or constraints change.

---

## Quick Index

[Tech Stack](#tech-stack) · [Architecture](#architecture) · [Features](#features) · [User Flows](#user-flows) · [UI & Design](#ui--design-system) · [Non-Functional](#non-functional-requirements) · [Constraints](#constraints) · [Success Criteria](#success-criteria) · [Future](#future-considerations)

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Map renderer | MapLibre GL JS ^5.21.0 | Vector/raster display, geolocation overlay, terrain |
| Terrain protocol | PMTiles ^4.3.0 | `pmtiles://` protocol registered before map init |
| Build | Vite ^8.0.2 | Dev server, bundling, HMR |
| Runtime | Vanilla ES Modules ES2020+ | No framework |
| Storage | IndexedDB (`personal-map-db`) | Favorites persistence |
| Offline | Service Worker | App shell caching |
| Geolocation | Geolocation API | Opt-in position tracking |
| Elevation lookup | Open-Meteo Elevation API | Optional online fallback/comparison for favorite elevation |
| Optional cloud backup | PocketBase JS SDK ^0.27.3 + `https://pb.kanvana.com` | Authenticated favorite backup to `maphop_favourites` |
| Unit tests | Vitest ^4.1.2 + jsdom ^29.0.1 + fake-indexeddb ^6.2.5 | 292 tests |
| E2E tests | Playwright ^1.65.1 (Firefox + Chromium) | 42 tests per browser |

---

## Architecture

### File Structure

```
src/
├── index.html              Map page shell and control menu
├── settings.html           Favorites backup and future config
├── impressum.html          Legal/privacy page
├── css/
│   ├── maphop.css          Live map styles and control menu
│   ├── app-page.css        Shared secondary page chrome
│   ├── settings.css
│   └── impressum.css
├── js/
│   ├── maphop.js           Map page bootstrap and dependency wiring
│   ├── location-tracker.js Geolocation state, geo-math, overlay rendering
│   ├── favorite-store.js   IndexedDB CRUD and sync reconciliation for favorites
│   ├── favorite-elevation.js Device/Open-Meteo elevation choice rules
│   ├── favorite-cloud-store.js PocketBase auth/device ID and remote favorite create
│   ├── favorite-sync.js    Favorite sync at sign-in
│   ├── favorite-transfer.js JSON import/export validation
│   ├── settings.js         Settings page behavior
│   ├── page-shell.js       Shared page title, version and service worker wiring
│   ├── service-worker.js   SW registration
│   ├── impressum.js
│   └── map/
│       ├── base-map-registry.js    Source-of-truth base map definitions and attribution metadata
│       ├── base-layer-controller.js Style switching, 12s timeout, rollback
│       ├── terrain-controller.js   DEM/hillshade lifecycle across style reloads
│       ├── attribution-controller.js Attribution widget from structured metadata
│       ├── favorites-panel.js      Favorites menu, crosshair flow, naming modal, share/save/delete
│       ├── favorites-overlay.js    GeoJSON pin layer, hover popup, toggle persistence
│       ├── share-location.js       Share URL builder and query-param parser
│       ├── menu-controller.js      Menu open/close and section state
│       ├── install-prompt-controller.js PWA install prompt and iOS hint
│       └── dom.js                  Centralized map-page DOM lookups
├── public/
│   ├── sw.js               Service worker (network-first, scope /)
│   ├── manifest.webmanifest PWA manifest (standalone, portrait, scope /)
│   └── images/             App icons 72–512px (maskable variants)
└── images/                 Map style previews

tests/
├── unit/                   Vitest + jsdom (292 tests across 23 files)
└── e2e/*.spec.js          Playwright Firefox + Chromium (42 tests each)

doc/
├── architecture/code-map.md  Module ownership quick-navigation guide
└── spec/product-spec.md      This file
```

### Design Principles

1. **Thin orchestration** — `maphop.js` bootstraps and wires; behavior lives in focused controllers under `src/js/map/`.
2. **Small modules** — each capability has one obvious module home.
3. **Local-first** — IndexedDB for persistence, no network dependency for user data.
4. **Progressive enhancement** — map works without geolocation, favorites, or service worker; each layers on independently.
5. **Graceful degradation** — base map switches fall back on timeout; imports validate early; offline serves cache.
6. **Structured attribution** — provider metadata renders via DOM creation, never `innerHTML`.

### Module Boundaries

| Module | Responsibility |
|--------|----------------|
| `maphop.js` | Create MapLibre instance, instantiate controllers, wire cross-controller events |
| `base-map-registry.js` | Base map labels, style URLs, structured attribution data |
| `base-layer-controller.js` | Style loads, 12s timeout, active-layer state, rollback on failure |
| `terrain-controller.js` | DEM and hillshade sources/layers across terrain toggles and style reloads |
| `attribution-controller.js` | Render attribution from structured metadata; DOM node creation only |
| `location-tracker.js` | Geolocation state, follow mode, idle timeout, location overlay rendering |
| `favorites-panel.js` | Favorites list, crosshair selection, naming modal, share/save/delete, map navigation |
| `favorite-elevation.js` | Device/Open-Meteo elevation selection for saved favorites |
| `favorite-cloud-store.js` | PocketBase client, auth state, local device ID, and remote favorite creation |
| `favorite-sync.js` | Sync at sign-in: upload, signed-in user checks, cleanup of abandoned uploads; `favorite-store.js` reconciles the local rows |
| `favorites-overlay.js` | GeoJSON source/layer, pin image, hover popup, toggle state, style-reload restore |
| `menu-controller.js` | Menu visibility and section expansion state |
| `share-location.js` | Build share URLs; parse incoming `lat`/`lng`/`z` query params |
| `install-prompt-controller.js` | `beforeinstallprompt` capture; iOS standalone hint with 7-day snooze |
| `dom.js` | Centralized map-page DOM queries |

**Rule:** New map features → dedicated module under `src/js/map/`. Pure geolocation overlay logic → `location-tracker.js`. Cross-page shell logic → `page-shell.js`. Keep `doc/architecture/code-map.md` aligned when module responsibilities move.

---

## Features

### 4.1 Map Display

| Property | Value |
|----------|-------|
| Default center | 14.268°E, 46.59026°N |
| Default zoom | 15 |
| Max pitch | 85° |
| Rotation / pitch | Right-click drag (desktop); two-finger gestures (touch) |
| Attribution | Custom widget; built-in MapLibre control hidden |

- Map renders immediately on load with the default base layer (OpenFreeMap Liberty).
- Fills 100% of viewport; pan and pinch-zoom work on touch and desktop.

### 4.2 Base Map Selection

The **Map style** gallery offers eleven built-in maps. Thunderforest Outdoors and Transport are also available when a build-time API key is configured.

| Key | Name | Tile Size | Max Zoom |
|-----|------|-----------|----------|
| `bergfex` | Bergfex OSM | 512px | 20 |
| `osm` | OpenStreetMap | 256px | 19 |
| `openfreemap` | OpenFreeMap Liberty | Style JSON | — |
| `opentopo` | OpenTopoMap | 256px | 17 |
| `outdoors` | Outdoors (Thunderforest) | 256px | 22 |
| `transport` | Transport (Thunderforest) | 256px | 22 |
| `cyclosm` | CyclOSM | 256px | 20 |
| `esriSatellite` | Esri Satellite | 256px | 19 |
| `basemapGrauWmts` | basemap.at Grau WMTS | 256px | 20 |
| `mtbmap` | MtbMap | 256px | 18 |
| `usgs-topo` | USGS Topo · US only | 256px | 16 |
| `swissimage` | SWISSIMAGE · Switzerland | 256px | 20 |
| `topplusopen` | BKG TopPlusOpen · Germany | 256px | 18 |

**Persistence:** `localStorage` key `maphop-base-layer`; saved on successful style load; restored on page load (no second load needed); fallback `openfreemap`.

- Switching triggers a 12-second style-load timeout; failure reverts to the previous layer and shows an error toast.
- Menu button disabled during style loading. The previous choice stays checked, the pending choice shows a loading indicator, and further activations are ignored until the switch or rollback finishes.
- The main menu shows the active map's name under **Map style**.
- Each option shows a local screenshot from `src/images/base-map-previews/`. The maps show Viktring (46.58955° N, 14.26922° E) at zoom 14, except for USGS Topo (Boulder) and SWISSIMAGE (Bern). Preview credits appear below the gallery. Browsing sends no requests to inactive providers, and names remain readable if an image is missing.
- The gallery uses two columns from 300 CSS pixels of available width and compact rows below that.
- Regional maps name their coverage and remain selectable everywhere. Selecting one keeps the camera position and never requests the device location.
- The BKG TopPlusOpen credit shows the year of the last successful BKG tile load.
- The `outdoors` and `transport` options are included only when `VITE_THUNDERFOREST_API_KEY` is present at build time; otherwise their menu buttons stay hidden and disabled.
- After every style load: terrain source re-added → hillshade re-applied (if active) → geolocation overlay re-applied (this order keeps location dot above hillshade).
- Attribution panel updates on every switch.
- If `localStorage` is unavailable, falls back to openfreemap silently.

### 4.3 Geolocation Tracking

Opt-in via the **Location section** (accordion, default closed) in the control menu.

**GeoJSON source** `user-location` with these layers, bottom to top:

| Layer ID | Type | Visual |
|----------|------|--------|
| `user-location-accuracy` | Fill | Faint green accuracy radius circle, in real meters |
| `user-location-accuracy-outline` | Line | 1.5px green outline of the accuracy circle |
| `user-location-shadow` | Circle | Soft dark shadow under the dot |
| `user-location-edge` | Circle | Thin dark outer edge around the dot |
| `user-location-point` | Circle | 8px-radius Maphop green dot with a 4px white ring |
| `user-location-heading` | Symbol | Dark arrowhead with a white outline just outside the dot, direction of travel |

The dot and arrow keep the same pixel size at every zoom and stay readable on light, dark, and satellite maps. The arrow stays aligned to the direction of travel when the map is rotated. Only the accuracy circle scales with zoom, because it shows GPS uncertainty on the ground.

**Config:** high accuracy; fresh fixes (maximum age 0 ms); timeout 15,000 ms; 48-point accuracy polygon; 10-second heading hold; 15-minute idle auto-stop.

- The first fix centers the map at zoom 18 or the current zoom if closer.
- In **follow mode**, each GPS update pans to the new fix over 160 ms at the current zoom.
- Moving the map manually suspends follow and reveals the **Re-center** button at the bottom-left. The location marker continues to update.
- **Re-center** moves to the latest fix at zoom 18 or closer and resumes follow.
- The dot and arrow are drawn above the calculated route line.
- The direction arrow appears only when moving (speed >0.7 m/s, or at least 5 m covered). It uses the device `heading` when available; otherwise the bearing from a reference point that advances once at least 5 m are covered, even over several fixes.
- After movement stops, the arrow keeps the last direction for 10 seconds, then disappears and leaves the dot. Without a device speed, each further 1 m from the reference point counts as movement. The next direction is measured from where movement stopped.
- Auto-stop after 15 minutes of inactivity (no pointer/touch/wheel/key events); toast notification.
- Tracking stops and overlay hides on `visibilitychange` (hidden) or `pagehide`.
- Permission denial stops tracking. Temporary unavailability and timeouts show a toast and keep the watch active for the next fix.

### 4.4 Map Attribution Widget

`©` button fixed `bottom: 8px; right: 8px`; toggles a glass panel above it (max-width `min(300px, 100vw − 24px)`).

- Hidden by default; global `click` closes it.
- Renders from structured metadata in `baseMapConfigs` via DOM node creation; no HTML injection.
- Appends `· Hillshade © basemap.at · Terrain © Mapterhorn` while terrain is active.
- Updates on every base map switch and terrain toggle.

### 4.5 Favorites (Saved Locations)

| Property | Value |
|----------|-------|
| Database | `personal-map-db` |
| Object store | `favoriteLocations` |
| Key | Auto-increment |
| Fields | `name`, `longitude`, `latitude`, `createdAt`, optional `elevationMeters`, `elevationSource`, `elevationAccuracyMeters`, `pocketBaseId` |
| Coordinate display | 5 decimal places |
| Menu row display | Favorite name + elevation only when available; no coordinates or fallback secondary text |
| Sort order | Newest-first |

- **Add**: "Add Favorite" closes menu, enters crosshair selection mode over the live map. User pans/zooms; map center under crosshair is the target. "Save This Spot" captures center and opens naming modal (default name = current date). Confirm stores to IndexedDB; toast confirms. Cancel / `Escape` / backdrop click aborts.
- **One map selection at a time**: starting Add Favorite cancels an unfinished route pick and keeps the route points already set. Starting a route pick cancels the favorite crosshair. While the crosshair is active, map taps trigger no directions or nearby-place requests.
- **Elevation on save**: saved favorites include best-guess elevation in meters when available. If the device provides altitude and the selected point is within the latest GPS accuracy radius (minimum 30m) of the latest GPS fix, prefer the device value. When online, call `https://api.open-meteo.com/v1/elevation?latitude={latitude}&longitude={longitude}` for the selected coordinates. If both values exist and differ by more than `max(30m, deviceAltitudeAccuracy || 0)`, ask the user which value to save; default/recommended choice remains the device value. If the device value is unavailable or ineligible, use Open-Meteo when available. If the lookup fails or the app is offline, save the favorite without elevation rather than blocking the save.
- **Navigate**: tapping a favorite eases to coordinates (650ms `easeTo`) and closes menu.
- **List display**: the Favorites menu shows each favorite's name and stored elevation when available; latitude/longitude and fallback secondary text are not shown in the menu list.
- **Delete**: inline trash icon removes entry and refreshes list.
- **Share**: share button generates a deep link; native share sheet when available, otherwise copies to clipboard.
- **Shared location receiver**: opening Maphop with valid `lat`+`lng` params centers the map, places a pin, and shows the shared location banner (§4.9).
- **Overlay**: "Show on Map" toggle displays favorites as pin markers on the live map (§4.8).
- Favorites remain local-first by default; authenticated users can additionally back up favorites to PocketBase (§4.12).

### 4.6 Settings & Favorites Transfer

| Property | Value |
|----------|-------|
| Page | `settings.html` |
| Export format | GeoJSON `FeatureCollection` (RFC 7946) |
| Export filename | `maphop-favorites-YYYY-MM-DD.geojson` |
| Max import file size | 64 KB |
| Max imported favorites | 250 |
| Max favorite name length | 80 characters |

**Export shape:**
```json
{
  "type": "FeatureCollection",
  "features": [{
    "type": "Feature",
    "geometry": { "type": "Point", "coordinates": [longitude, latitude] },
    "properties": {
      "name": "My Place",
      "createdAt": 1712345678901,
      "elevationMeters": 502,
      "elevationSource": "device",
      "elevationAccuracyMeters": 12
    }
  }]
}
```

**Import formats accepted:**

| Format | Detection |
|--------|-----------|
| GeoJSON `FeatureCollection` | `payload.type === "FeatureCollection"` |
| Legacy `maphop-favorites` envelope | `payload.format === "maphop-favorites"` |
| Raw JSON array | Top-level array of objects |

- Export: timestamped `.geojson`, valid GeoJSON, loadable in QGIS / geojson.io.
- Export includes elevation metadata in GeoJSON feature properties when stored.
- Import: validates structure and coordinate ranges; accepts optional numeric elevation metadata; skips duplicates already in IndexedDB; rejects invalid/oversized/malformed files with user-facing status.
- Settings page shows current favorites count and refreshes after import.

### 4.7 Progressive Web App

| Property | Value |
|----------|-------|
| Display mode | Standalone |
| Orientation | Portrait-primary |
| Theme color | `#0d1b20` |
| Start URL / Scope | `/` |
| Icons | 72, 128, 144, 192 (maskable), 512 (maskable) px |

**Service worker:** registers at `/sw.js`, scope `/`, production only (HTTPS). During installation it caches the built app: the map, settings and legal pages with their JavaScript, CSS, map worker, manifest and icons, so the app opens offline after one completed online visit to any of these pages. Map style preview images are left out of the install cache to limit the first download. Strategy after installation: network-first for same-origin; cross-origin tile requests bypass cache. Old caches deleted on `activate`; `skipWaiting` + `clients.claim` takes control immediately.

**Install prompts:**
- **Android/Chrome**: `beforeinstallprompt` captured; glass-panel install banner (bottom) with Install + Dismiss.
- **iOS Safari**: "Tap Share → Add to Home Screen" hint; dismissing snoozes 7 days via `localStorage` key `ios-hint-snoozed-until`; reappears after snooze expires.
- Both banners hide on `appinstalled` or when already in standalone mode.

### 4.8 Favorites Map Overlay

| Property | Value |
|----------|-------|
| Source ID | `favorites-overlay` |
| Layer ID | `favorites-overlay-pins` |
| Layer type | `symbol` |
| Image ID | `favorites-pin` |
| Pin SVG | Teardrop, `#6ff2bd` fill, dark stroke, 31×42 px (30% larger than 24×32 viewBox) |
| Icon size | `0.7` |
| Icon anchor | `bottom` |
| Persistence | `localStorage` key `maphop-favorites-overlay` (`"1"` = visible) |
| Hover / click | `maplibregl.Popup` at `bottom` showing favorite name, elevation, latitude, and longitude |

- Toggle button in Favorites section; `data-state` flips `"active"` / `"idle"`.
- GeoJSON source updated (`setData`) on every save, delete, or load.
- `ensureAfterStyleLoad()` re-registers pin image and re-adds source/layer after every base map switch, restoring previous visibility.
- Cursor changes to `pointer` on pin hover. Hover opens a popup that closes on `mouseleave`; click/tap opens the same details popup for touch users.

### 4.9 Shared Location Receiver

Trigger: valid `lat` + `lng` query params on page load (optional `z` for zoom).

| Property | Value |
|----------|-------|
| Pin marker | `maplibregl.Marker`, same pin SVG, anchor `bottom` |
| Banner | Fixed top-center; `top: max(1.25rem, safe-area-inset-top + 1rem)`; z-index 300; glass panel; max-width 440px |
| Banner contents | Pin icon · descriptive text · "Add to Favorites" button · Dismiss (✕) |

- Map centers on shared coordinates on load.
- "Add to Favorites" → dismisses banner/pin, opens naming modal at shared coordinates via `favoritesPanel.promptFavoriteNameAt()` (bypasses crosshair step).
- ✕ → removes pin and banner; map stays centered.
- No banner or pin on normal (non-shared) page loads.

### 4.10 3D Terrain

Toggle in the Location section, below the tile-provider privacy note.

| Property | Value |
|----------|-------|
| DEM source ID | `terrain-source` |
| DEM provider | Mapterhorn — `https://tiles.mapterhorn.com/tilejson.json` |
| DEM encoding | `terrarium` (PMTiles) |
| Exaggeration | `1` |
| Hillshade source ID | `hillshade-source` |
| Hillshade provider | basemap.at — `mapsneu.wien.gv.at/basemap/bmapgelaende/grau/google3857/{z}/{y}/{x}.jpeg` |
| Hillshade tile size / max zoom | 256px / 18 |
| Hillshade opacity | `0.4` |
| Pitch on enable | 45° (600ms `easeTo`) |
| Pitch on disable | 0° (600ms `easeTo`) |

- Enable: adds DEM source → adds hillshade source/layer → `map.setTerrain()` → pitch 45°.
- Disable: `map.setTerrain(null)` → removes hillshade layer/source → pitch 0°.
- DEM source **always kept alive** (not removed on disable).
- After every style switch: `ensureTerrainAfterStyleLoad()` re-adds DEM source unconditionally; re-applies full terrain stack if active. Hillshade layer added **before** geolocation layers so location dot renders on top.
- Attribution appends `· Hillshade © basemap.at · Terrain © Mapterhorn` while active.

### 4.11 Compass & Orientation Reset

| Property | Value |
|----------|-------|
| Position | Bottom-left, stacked above Re-center button |
| Visibility | `Math.abs(bearing) >= 0.5°` **OR** `pitch >= 0.5°` |
| Reset | `easeTo({ bearing: 0, pitch: 0 })` 400ms |

- SVG needle counter-rotates by `−bearing` so north tip always points geographic north.
- Listens to both MapLibre `rotate` and `pitch` events via shared `updateCompassButton()`.
- Resets **both** bearing and pitch in one animation, then hides.

### 4.12 PocketBase Favorite Backup

Optional Settings-page feature for authenticated users. Before auth, IndexedDB is the source of truth. After auth, PocketBase is the write source and IndexedDB is a local cache for map rendering.

| Property | Value |
|----------|-------|
| PocketBase URL | `https://pb.kanvana.com` |
| Auth collection | `users` |
| Favorite collection | `maphop_favourites` |
| Local device ID key | `maphop-pocketbase-device-id` |
| Remote coordinate field | `geom: { lon, lat }` |

**Remote create body:**
```json
{
  "name": "My Place",
  "user": "pocketbase-user-id",
  "deviceId": "local-device-uuid",
  "geom": { "lon": 14.271117, "lat": 46.5953463 },
  "elevation": 502,
  "elevation_source": "device",
  "elevation_accuracy": 12,
  "deleted": false
}
```

- Settings page shows a simple PocketBase sign-in control. The first implementation uses email/password inputs plus a single authenticate button; credentials are sent to PocketBase via `users.authWithPassword()`, the password field is cleared after every attempt, auth errors are shown generically, and raw auth failures are not logged to the console. Auth controls are disabled while a login request is in flight to prevent duplicate submissions.
- After successful auth, the app creates or reuses a random local device ID in `localStorage`, uploads local favorites missing `pocketBaseId`, fetches all `maphop_favourites` records visible to the authenticated user, and reconciles the local IndexedDB cache with that PocketBase snapshot.
- Before replacing local rows, sync confirms that the same user is still signed in. If not, local favorites stay untouched and Settings says the sync did not finish.
- Reconciliation is one IndexedDB transaction. It keeps favorites added locally during the sync, including from another tab, and does not bring back favorites deleted during it. Kept favorites that are not backed up yet are uploaded at the next sign-in, and the status message gives their count.
- When PocketBase auth is valid, new favorites create a `maphop_favourites` record first, then cache locally with the returned `pocketBaseId`.
- When PocketBase auth is valid and a favorite has `pocketBaseId`, delete calls the PocketBase delete API first, then removes the local cached favorite.
- If PocketBase create/delete fails after auth, the local cache is left unchanged and a user-facing status explains the remote operation failed.
- Logout clears the PocketBase auth store; it does not delete local favorites or the local device ID.

### 4.13 Route Summary Sheet

When a route is successfully calculated, the route details appear in a summary sheet. It replaces the earlier destination-anchored map popup, which was often off-screen or hidden behind the menu on phones.

**Layout (responsive, one DOM component `#routeSummary` in `index.html`):**
- **Mobile (< 700px):** bottom sheet, full width, docked above the safe-area inset, with a drag handle. It has two states:
  - *Collapsed (default):* one row about 64px tall showing the profile icon, **distance**, **duration**, **Reverse route** button and expand chevron. The map stays almost fully visible.
  - *Expanded:* adds ascent/descent, the walking round-trip estimate, the ordered point list (Start / Stop n / Destination) with leg details, and the actions. Expand or collapse it by tapping the handle or the row, or by swiping up or down.
- **Desktop (≥ 700px):** a floating card at the bottom-left, 320px wide, always expanded, so it never overlaps the control menu on the right. On narrower desktop windows it shrinks to `min(320px, 100vw − 448px)` so it still clears the open 400px menu. The toggle and chevron are hidden, and clicking the header does not change the expand state.
- **Map controls:** while the sheet is visible, the bottom-docked map controls (re-center, compass, location, attribution), the status toast and the PWA install banner move up by the sheet's live height (`--route-summary-height`), following it as it expands or collapses. On desktop only the re-center and compass buttons, which share the bottom-left corner with the card, are lifted.
- Uses the app's dark glass panel styling (`--panel`, `--panel-border`, `--accent`), not the default white MapLibre popup.

**Content:**
- Route type label (Hiking / Mountain bike / Walking) and a small profile icon (walker or bike) in the collapsed row.
- Distance and duration, using the existing formatters, shown as the primary figures.
- Total ascent and descent (↑ m / ↓ m), from the ORS `elevation: true` summary. This row is hidden if the API doesn't return it.
- **Duration source:** ORS ignores elevation when it estimates time for foot profiles (see upstream GIScience/openrouteservice#1121), so a flat 3 km route and a steep 3 km climb get the same time.
  - **Hiking and Walking:** Maphop calculates the time on the device using **DIN 33466** (the German/Austrian alpine-club standard): flat time = distance ÷ 4 km/h, climb/descent time = ascent ÷ 300 m/h + descent ÷ 500 m/h, total = the larger of the two + half of the smaller. This is the primary duration shown, labelled "Hiking time (DIN 33466)". If ORS returns no ascent/descent, it falls back to the ORS duration.
  - **Mountain bike:** Maphop calculates a slope-aware riding time on the device: time = distance ÷ 18 km/h + ascent ÷ 750 m/h. Descent adds no time. The two constants were fitted to one recorded mountain-bike ride analysed in 200 m segments (16.5 km, 412 m up, 88 min including slow sections); against that ride's strict moving time (82 min) the estimate is about 10% conservative. It is labelled "Riding time (est.)" and is moving time only, without breaks. If ORS returns no ascent, it falls back to the ORS duration labelled "est.".
  - The Routing panel and sheet show the same outbound duration. For Hiking and Walking, they also show an out-and-back estimate. The return retraces the same route, with ascent and descent swapped in the DIN 33466 calculation. When elevation is unavailable, the round-trip estimate uses twice the ORS duration and displays “est.”.
  - When the DIN 33466 method is used, its label links to an in-app guide from either view. The guide explains the calculation and gives a worked example. It notes that DIN 33466 is the standard in Austria and Germany and is deliberately conservative (it allows for groups and less experienced hikers), and that fit hikers typically beat these times by about 15–25%. It also describes SAC difficulty grades T1–T6 and links to the full SAC scale. It opens as a scrollable bottom sheet on phones and a centered dialog on desktop, with keyboard dismissal and focus returned to the link.
- Both views show route point labels and pin colours (green start, blue stops, red destination). Between successive points, show routed distance and estimated time using the corresponding ORS segment and the chosen profile's timing method. If segment elevation is unavailable, use ORS time. For a route with two points and no segment details, use the route totals as the single leg. Coordinates are omitted from both views.
- In the Routing panel, every selected point has a labelled trash button with a 44px touch target. Removing a point updates the pins, keeps the remaining points in order, and recalculates the route when at least two points remain. A lone point becomes the Start and can also be removed.

**Actions:**
- **Fit route:** zooms the map to the route bounds with a 40px margin. On phones the bottom padding adds the sheet's current height; on desktop the card is at the side, so only the margin is used.
- **Reverse route** swaps the start and destination, reverses intermediate stops, and recalculates with the selected profile. The button is in the summary header on phones and desktop. The Routing panel also offers it once both endpoints are set.
- **Edit:** opens the control menu on the Routing section.
- **Clear:** clears the route, using the same behaviour as the panel's "Clear route" button.
- **Close (×):** hides the sheet but keeps the route on the map. Re-opening the Routing panel or recalculating the route shows the sheet again.

**Lifecycle:**
- A route is accepted only when it has valid geometry, distance and duration. Otherwise the calculation fails and no line or summary appears.
- Shown after each successful route calculation and replaced on recalculation (profile change, point drag, reorder, reverse, add or remove stop).
- Hidden while a new route request is in flight, on route failure, on Clear, and when the routing panel is closed.
- After the first successful route, the map fits to the route bounds automatically, once per new route.
- Accessibility: `role="region"` with `aria-label="Route summary"`, `aria-live="polite"` on the primary figures, keyboard-operable buttons, and transitions disabled when `prefers-reduced-motion` is set.

### 4.14 Routing Request Lifetime

This change covers request lifetime only. The existing routing controller interface and the summary sheet described in §4.13 remain in place, including slope-aware durations, point details, and Fit/Edit/Clear actions.

- A route calculation belongs to the ordered points and routing profile captured when it starts. Geometry, distances, times, and the summary point order must all describe that same calculation.
- Changing points or profile, clearing the route, or closing routing invalidates earlier route calculations and pending routing location lookups. Starting another location lookup supersedes the previous lookup.
- Invalidated work cannot change route geometry, markers, summary, or status, whether it completes successfully or fails. Closing and reopening routing does not make earlier work valid again.
- Abort route requests where possible, and independently check that each completion still belongs to the current calculation after asynchronous work. Browser location lookups that cannot be aborted are ignored when invalidated.
- Every recalculation immediately removes the previous route geometry, distance/duration display, and summary. On failure, preserve the selected points and markers for retry and show the current calculation's failure status. When the menu is closed, also show the failure as a toast on the map.
- A base-map style reload restores current accepted route geometry without invalidating the calculation or starting another request.

**Implementation scope:** concentrate calculation ownership inside the existing routing module. This earlier change left the module's public interface unchanged; the map selection hand-over in §4.5 (`cancelSelection`, `isSelecting`, `onSelectionStart`) was added since. Avoid a forwarding module or generalized provider abstraction. Capture points/profile before sending a request and keep result presentation tied to those captured values.

**Acceptance checks:** delayed route success/failure cannot overwrite a newer calculation; Clear and Close suppress pending completions even after reopening; delayed location success/failure cannot override newer user choices; profile changes clear stale geometry and summary even if recalculation fails; accepted results still restore after a style reload. Retain existing routing and production rendering coverage.

---

### 4.15 Menu Place Search

- Clicking/tapping an unclaimed map point sends its coordinates to ORS `/pelias/v1/reverse` with OSM sources, a 0.1 km radius, `venue,address,street` layers, and up to three matches. Display names, addresses, and available distances in a responsive details panel; never open a map-anchored popup or change the map view. Matches reporting distances beyond 100 metres are omitted.
- The nearby panel uses the app’s dark styling: full-width at the bottom on phones (<700px), and a full-height sidebar docked flush left on desktop (≥700px), up to 360px wide (40vw in smaller windows). Desktop results scroll independently between the header and footer. Move desktop re-center and compass controls beside the sidebar; on phones lift map controls above the sheet. Temporarily hide an existing route summary while nearby places are visible; closing restores the route summary without changing route state.
- Nearby Close, nearby Clear, and menu Clear remove the panel and pin and cancel pending work. A new click replaces the lookup; late results cannot overwrite newer clicks, typed searches, or clearing. Opening route or favorite selection dismisses nearby results. Only one map selection is active at a time (§4.5). Those selection clicks and existing DOM/GeoJSON marker clicks do not start reverse lookups.
- The nearby panel offers **Route from here** and **Route to here** for the pinned spot (not for individual listed places), as shortcuts for the Routing panel's on-map selection.
  - **Route from here** sets the routing start. With no destination, it opens Routing with "Now select a destination."; otherwise it recalculates the route, keeping stops.
  - **Route to here** is shown only when a routing start exists. It sets or replaces the destination, keeps stops, and recalculates the route.
  - Both close the nearby panel and remove its pin. They follow the same request lifetime rules as on-map selection, and the point is sent to openrouteservice only when a route is calculated.
  - Both buttons have 44px touch targets and are keyboard operable on phones and desktop.

- A “Clear search” button appears when a query or pin exists. It resets the query, results, and status; removes the search pin and its map attribution; invalidates pending requests; and returns focus to the input without moving the map. Deleting the entire query has the same clearing behavior.

- A compact search input and submit button appear below “Explore the map” in the open menu; search is hidden in category detail views. Match existing menu styling with 44px minimum touch targets, visible focus, and no automatic keyboard opening.
- Enter, the mobile Search key, or the search button submits to ORS `/pelias/v1/search` using the existing `VITE_OPENROUTESERVICE_API_KEY`, OSM sources, and five worldwide results. No autocomplete or device-location lookup.
- Results show safely rendered place names and addresses as keyboard-accessible buttons. Loading, empty results, unavailable service, and missing key have inline status messages. Changed queries invalidate pending results; requests time out after 15 seconds.
- Selection closes the menu, dismisses the keyboard, replaces the search marker, and fits valid result bounds (maximum zoom 16) or flies to the coordinates at zoom 16. Honor reduced motion. Pause location-following so GPS updates do not undo the selected view; tracking remains available.
- Query and results persist only in page memory, including when the menu is reopened. Requests bypass persistent app caching; provider credits appear with results and in map attribution while the search pin is visible, including after style changes.
- No backend, additional dependencies, persistent history, or routing actions are added.

---

## User Flows

### Flow 1: First Visit
```
Open URL → map loads (openfreemap default location)
  → (optional) switch base map → (optional) enable location → (optional) add favorite
```

### Flow 2: Location Tracking
```
Menu → "Show My Location" ON → browser permission prompt
  → GPS fix → map zooms to 18 or closer → direction arrow when moving
  → 15 min idle → auto-stop + toast
  → OR toggle OFF → stops immediately
```

### Flow 3: Add Favorite
```
Pan to POI → menu → "Add Favorite"
  → menu closes, crosshair appears
  → pan/zoom until target is under crosshair
  → "Save This Spot" → naming modal → confirm
  → online elevation lookup runs; if device and Open-Meteo strongly disagree, choose value
  → toast: "Saved [name]."
  → later: menu → Favorites → tap entry → map eases there, menu closes
```

### Flow 4: Re-center After Pan
```
Tracking active + GPS fix → user drags map
  → Re-center button appears, follow suspends
  → tap Re-center → centers on last GPS position at zoom 18 or closer → follow resumes → button hides
```

### Flow 5: 3D Terrain
```
Menu → Location section → "3D Terrain" ON
  → map pitches 45° (600ms), hillshade appears
  → right-click drag / two-finger gesture → rotates/tilts → compass button appears
  → "3D Terrain" OFF → pitch 0°, hillshade removed
```

### Flow 6: Base Map Switch
```
Menu → Map style → compare previews → tap provider
  → previous choice stays checked; pending choice shows loading; menu button disabled
  → success: terrain/overlay restored → menu closes → toast confirms
  → OR timeout (12s): reverts to previous map → error toast
```

### Flow 7: Compass Reset
```
Map rotated → compass button appears, needle points north
  → tap → bearing + pitch reset to 0° (400ms) → button hides
```

### Flow 8: PWA Install
**Android:** `beforeinstallprompt` → install banner → tap Install → native dialog → installed.
**iOS:** hint banner appears in Safari → tap ✕ → 7-day snooze → reappears → follow instructions → standalone mode.

### Flow 9: Favorites Backup
```
Settings → review count → "Export favorites JSON" → file downloads immediately
  → OR "Import favorites JSON" → pick file → validates → imports unique → count refreshes
```

### Flow 9b: PocketBase Favorite Backup
```
Settings → enter PocketBase email/password → Authenticate
  → auth succeeds → app creates/reuses local device ID
  → uploads local favorites without pocketBaseId
  → fetches all PocketBase favorites for the signed-in user
  → confirms the same user is still signed in (otherwise local favorites stay untouched)
  → reconciles IndexedDB with the remote snapshot, keeping favorites added during the sync
  → save favorite on map → PocketBase create succeeds → local cache row saved
  → delete favorite → PocketBase delete succeeds → local cache row removed
```

### Flow 10: View Favorites on Map
```
Menu → Favorites → "Show on Map" toggle ON → pins appear on map
  → hover pin → popup shows name → move away → popup closes
  → toggle OFF → pins disappear (state persists across reloads)
```

### Flow 11: Share Favorite
**Sender:** Favorites → share button → native share sheet OR URL copied to clipboard.
**Receiver:** open shared link → map centers on coordinates → pin marker + banner appear → "Add to Favorites" → naming modal → save; OR ✕ → dismiss.

### Flow 12: Route Summary Sheet
```
Routing panel → select start + destination (+ optional stops) → route request succeeds
  → app computes DIN 33466 time for foot profiles and the riding-time formula for bike, from ascent/descent (fallback: ORS time)
  → map fits to route; summary sheet slides up (mobile: collapsed row with distance + time;
    desktop: bottom-left card)
  → mobile: tap/swipe up → expanded (ascent/descent, round-trip walking time, point list with leg details, Fit / Edit / Clear)
  → Edit → Routing panel → remove a point with its trash button → recalculate remaining route
  → Clear → route + sheet removed | × → sheet hidden, route stays
```

---

## UI & Design System

### Color Palette

| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#0d1b20` | Body background |
| `--panel` | `rgba(11, 18, 21, 0.78)` | Menu panel background |
| `--panel-border` | `rgba(227, 237, 233, 0.16)` | Panel borders |
| `--text` | `#edf4ef` | Primary text |
| `--text-muted` | `rgba(237, 244, 239, 0.68)` | Secondary text, coordinates |
| `--accent` | `#6ff2bd` | Buttons, active states, highlights |
| `--accent-strong` | `#17c08b` | Stronger accent variant |

Glass effect: `backdrop-filter: blur(18px) saturate(140%)`. Shadow: `0 18px 45px rgba(0,0,0,0.28)`. Safe area insets via `env(safe-area-inset-*)`.

### Component Inventory

| Component | Size / Position | Key Behavior |
|-----------|----------------|-------------|
| Menu button | 48×48px circle, top-right | Hamburger, toggles control panel |
| Control panel | Bottom sheet on mobile; full-height, flush-right sidebar on desktop (≥700px), up to 400px wide (44vw in smaller windows) | Fixed header, scrollable content, back navigation in category views, close button; location and attribution controls move beside the desktop sidebar |
| Location toggle | Full-width row | Animated pill, gradient active state |
| Terrain toggle | Full-width row, Location section (below privacy note) | Animated pill; top border separator |
| Favorite selection overlay | Full-map overlay | Centered crosshair + bottom action card; map remains interactive |
| Favorite naming modal | Centered dialog | Text input + cancel/save |
| Favorite item | Full-width card | Name + coordinates; inline share + delete |
| Favorite share button | 38×38px icon | Native share or clipboard copy |
| Show on Map toggle | Full-width row, Favorites section | Animated pill; `data-state`; persists to localStorage |
| Favorites pin | Map symbol layer | Green teardrop SVG; popup on hover |
| Layer option | Two columns of map screenshots, compact full-width rows below 300px of gallery width, min 48px high | Radio-style with mint outline and check mark when selected, separate focus outline and loading indicator |
| Section toggle | Full-width header | Chevron rotates 180° on expand; Location (default closed), Favorites, Maps |
| Status toast | 280px, bottom-center | Auto-hides 2.8s, slide-up animation; `aria-live="polite"` |
| Attribution widget | Bottom-right (8px, 8px) | `©` button + collapsible glass panel; outside click closes |
| Compass button | 36×36px circle, bottom-left ~70px | Hidden at bearing≈0 + pitch≈0; needle counter-rotates; tap resets |
| Re-center button | Pill, bottom-left 18px | Hidden unless tracking active and user has panned |
| Shared location banner | max 440px, top-center | Glass panel; pin icon + text + Add to Favorites + Dismiss |
| Install banner (Android) | max 440px, bottom-center | Glass panel; Install + Dismiss; `beforeinstallprompt` |
| Install hint (iOS) | max 440px, bottom-center | Glass panel; Share instruction + Dismiss; 7-day snooze |
| PocketBase auth controls | Settings card | Email/password inputs, authenticate button, logout button, auth/device status |

**Breakpoints:** Mobile bottom sheets below 700px; desktop docked sidebars from 700px. Opposite sidebars can be open together without overlapping.

---

## Non-Functional Requirements

### Privacy
- Place search sends the submitted query or explicitly clicked map coordinates, plus the browser's network address, to openrouteservice/HeiGIT. It does not request the device location. Queries/results stay in page memory only; the legal page discloses the provider.
- No accounts required; PocketBase auth is opt-in for cloud favorite backup.
- Geolocation opt-in; selected favorite coordinates are sent to Open-Meteo only during user-initiated favorite save elevation lookup.
- If PocketBase backup is enabled, saved favorite name, coordinates, optional elevation, device ID, and authenticated user context are sent to `https://pb.kanvana.com`.
- Menu displays: *"Remote map providers can infer your nearby area from the tiles your device requests."*
- Self-hosted, cookieless [Umami](https://umami.is) analytics (`https://analytics.gomogi.com`) is loaded on all pages. It sets no cookies and collects no personal data; the Impressum discloses it.
- Thunderforest and OpenRouteService API keys are compiled into the public client bundle — unavoidable for a static PWA. They are treated as public credentials, restricted provider-side to the `maphop.eu` referrer, and quota-capped.

### Performance

| Metric | Target |
|--------|--------|
| Runtime dependencies | 3 (MapLibre GL JS, PMTiles, PocketBase) |
| Base map switch timeout | 12 seconds max |
| Favorite navigation animation | 650ms |
| Toast display duration | 2.8 seconds |
| Location idle timeout | 15 minutes |

### Security

| Mechanism | Implementation |
|-----------|---------------|
| Content Security Policy | `<meta>` on all pages, all with `default-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; `index.html` allowlists all built-in tile providers, optional `api.thunderforest.com`, `tiles.mapterhorn.com`, `api.open-meteo.com`, and `pb.kanvana.com` in `connect-src`/`img-src` as needed; `settings.html` allows `https://pb.kanvana.com` in `connect-src`; MapLibre blob workers via `worker-src blob: child-src blob:`. Secondary pages otherwise use tighter policy. |
| Settings auth hardening | `settings.html` uses `form-action 'self'`, `Referrer-Policy: no-referrer`, password clearing after every auth attempt, generic failure messages, no raw auth-error logging, and disabled controls during login. PocketBase server must enforce HTTPS, exact CORS origins, auth rate limiting, password policy, and per-user collection rules. |
| Referrer Policy | `strict-origin-when-cross-origin` on `index.html`; secondary pages use `no-referrer`. |
| HTTP security headers | Set on the **nginx host**, not from the repo — the FTPS deploy mirrors `dist/` into `public_html/` and cannot touch server config, so drop-in files (`_headers`, `.htaccess`) are silently ignored. `doc/deploy/nginx-security-headers.conf` holds the directive block to apply: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy: geolocation=(self)`. `frame-ancestors` **must** be an HTTP header — browsers ignore it in a `<meta>` CSP. Re-verify with `curl -sSI https://maphop.eu/` after any host change. |
| Public API keys (accepted risk) | `VITE_THUNDERFOREST_API_KEY` and `VITE_OPENROUTESERVICE_API_KEY` are inlined into `dist/assets/main-*.js` by `vite.config.js`; the ORS key is sent as an `Authorization` header from the browser. A static client-only PWA cannot hide them. Exposure is quota/billing abuse, not data disclosure. Mitigated by provider-side referrer restrictions, quotas, and rotation on suspicion. |
| Cloud auth token (accepted risk) | The PocketBase SDK persists its JWT in `localStorage` (`src/js/favorite-cloud-store.js`), readable by any script on the origin. Standard for the SDK; the httpOnly-cookie alternative needs server support. Residual risk is held low by the strict CSP and the no-`innerHTML` rule below. |
| Input validation | Import: 64 KB cap, JSON parse guard, coordinate range check, 250-record limit, 80-char name limit, duplicate skipping. |
| DOM safety | User data renders via `textContent`, attribute assignment, explicit element creation; no `innerHTML`. |

### Accessibility
- Semantic HTML with `aria-expanded`, `aria-controls`, `aria-checked`, `aria-label`, `aria-live`.
- Touch targets minimum 48×48px.
- Status toast uses `aria-live="polite"`.

### Testing
- **Unit (Vitest + jsdom):** 292 tests across 23 files covering all pure-logic modules. Key decisions: `vi.resetModules()` + `new IDBFactory()` isolates IndexedDB per test; `vi.useFakeTimers()` drives the 15-minute idle timeout; `vi.mock('maplibre-gl')` stubs LngLatBounds for jsdom.
- **E2E (Playwright, Firefox + Chromium):** 42 tests per browser covering page titles, DOM structure, menu interaction and navigation, plus the add/reload/delete favorite flow, the location marker, shared location links, base map default/persistence/gallery/style-failure revert, the Settings export/import round trip, and favorite sync at sign-in. All third-party requests are stubbed. On WSL2/Linux, Chromium needs `playwright install-deps chromium` (for `libnspr4.so`); otherwise run `--project=firefox`.

### Offline Support
- Service worker caches the app shell during installation, so the app launches offline after one completed online visit (§4.7).
- Saved favorites are listed even when the map style fails to load; their map pins wait for the style.
- Previously loaded tiles remain in browser cache.
- Favorites and geolocation work fully offline.
- Favorite saves work offline; elevation is omitted when no device-eligible value or network lookup is available.
- PocketBase-managed favorites are online-only after auth; unauthenticated local favorite saves remain offline-capable.

---

## Constraints

### Always
- Stored favorites data stays on-device unless the user explicitly signs in to PocketBase backup.
- Favorite elevation lookup may send selected coordinates to Open-Meteo only after the user explicitly saves a favorite.
- PocketBase backup may send saved favorite data to `https://pb.kanvana.com` only after explicit user authentication.
- Base map switch failures revert to the previous working layer.
- Geolocation tracking stops on background/unload.
- `CHANGELOG.md` and this spec updated together for shipped changes.
- PWA deployment assumptions aligned across Vite config, manifest, and SW registration.
- HTTP security headers live in the nginx host config, never in a repo drop-in file; verify with `curl -sSI https://maphop.eu/` after deployment changes.

### Ask First
- Adding new tile providers (affects privacy, reliability, attribution).
- Changing the deployment path (requires Vite config + manifest + SW updates together).
- Adding any external network dependency beyond tile providers.
- Adding or changing cloud backup providers or PocketBase collection schema.

### Never
- Send location data to a server without explicit user action/authentication.
- Require user accounts or authentication for core map, local favorites, import/export, or offline use.
- Add analytics, tracking, or telemetry.
- Auto-prompt for geolocation on page load.
- Store user data outside the browser unless the user explicitly enables PocketBase backup. Non-sensitive UI state may use `localStorage` (current keys: `ios-hint-snoozed-until`, `maphop-base-layer`, `maphop-favorites-overlay`, `maphop-pocketbase-device-id`).
- Hardcode third-party API keys in source control. Browser-exposed tile keys must come from env/host secrets and be provider-restricted because users can still inspect them in deployed builds.

---

## Success Criteria

| Criterion | Measurement |
|-----------|-------------|
| Map loads | Default base layer renders within 3s on broadband |
| Base map switching | All built-in providers, plus optional `outdoors` and `transport` when configured, load or gracefully fall back |
| Base map preference persists | Last-used restored on reload; falls back to openfreemap when storage unavailable |
| Location tracking | Accuracy circle and dot render on activation; the direction arrow appears when moving; dot and arrow look the same at every zoom |
| Idle timeout | Tracking stops after 15 minutes of inactivity |
| Favorites CRUD | Save, list, navigate-to, and delete all work with toast feedback |
| Favorite elevation | Save includes best-guess elevation when device or Open-Meteo data is available; large disagreements prompt user choice; export/import preserve elevation metadata |
| Favorites sharing | Share produces a deep link opening Maphop at saved coordinates |
| Shared location receiver | Pin + banner on shared link load; "Add to Favorites" saves; dismiss removes pin/banner |
| Favorites backup | Export produces valid GeoJSON; import accepts all 3 formats; duplicates skipped |
| PocketBase backup | Authenticated Settings user gets a stable local device ID; each new local favorite creates one `maphop_favourites` record when online/authenticated; local saves continue when backup fails |
| PocketBase-managed writes | After auth, login sync uploads local unsynced rows, pulls all same-user PocketBase favorites, reconciles the local cache without losing favorites added during the sync, and new saves/deletes use PocketBase first |
| Favorites overlay | Pins toggle on/off; hover shows name popup; survives style switch; state persists |
| Offline launch | App shell and saved favorites load without network after one completed online visit |
| PWA installable | Passes Lighthouse PWA installability checks |
| Privacy preserved | Zero outbound requests except tile fetches; no cookies or analytics |
| Mobile usable | All interactions work on touch with safe area support |
| Accessibility baseline | No critical ARIA violations; all interactive elements keyboard-reachable |
| Re-center | Button appears on pan-while-tracking; tap re-centers and resumes follow |
| 3D Terrain | Terrain, hillshade, and 45° pitch activate/deactivate cleanly; survive style switch |
| Attribution | © panel shows correct provider credit; terrain suffix syncs with terrain state |
| Compass | Appears on rotation or tilt; needle tracks north; tap resets bearing + pitch to 0° |
| Architecture navigable | `doc/architecture/code-map.md` sufficient to locate owning module without reading `maphop.js` |
| Unit tests pass | `npm test` exits 0, all 292 tests green |
| E2E tests pass | `pnpm test:e2e` exits 0 in Firefox and Chromium |

---

## Future Considerations

Not committed work items — known gaps and potential directions:

- **Route/track recording** — leverage existing geolocation infrastructure for GPS tracks.
- **Favorite categories/tags** — organize beyond a flat chronological list.
- **Custom tile provider configuration** — user-defined tile URLs beyond the built-in maps and optional Thunderforest layers.
- **Distance measurement** — tap-to-measure between two points.
- **Dark/light theme toggle** — current dark theme is hardcoded.
- **Altitude/elevation profile** — surface per-point elevation from Mapterhorn DEM.
- **Terrain exaggeration slider** — tune exaggeration factor (currently fixed at 1×).
- **Multi-language support** — UI is currently English-only.
