# Changelog

## [Unreleased]

### Added

### Changed

### Fixed

### Removed

## [2.0.35] - 2026-12-31

### Added

### Changed

### Fixed

- Maphop now opens offline after a single online visit, including the settings and legal pages and shared location links. The visit can start on any of these pages.
- Installing Maphop now finds the app icon in every size. The install manifest pointed to missing files.
- Saved places are listed even when the map style fails to load. Their pins appear once a map style is available.
- Tapping the map while adding a favorite no longer sets a route point. Add Favorite now cancels an unfinished route pick and keeps the points already set, and starting a route pick closes the favorite crosshair.
- Signing in to favorite backup no longer removes favorites you save or import while it syncs, including from another tab, and no longer brings back favorites you delete meanwhile, even if the sync fails partway. If you are signed out before the sync ends, your local favorites stay in place and Settings says the sync did not finish.
- When a route can't be calculated, the map now says so even if the menu is closed. Your points stay in place for another try, and an incomplete answer from the routing service no longer leaves a line on the map.
- Opening Routing again works when the map style has not loaded. An existing route is drawn once a map style is available.

### Removed

## [2.0.34] - 2026-12-31

### Added

### Changed

- Map style now shows screenshots of the actual maps. Compare the same part of Viktring across styles, with Boulder and Bern for the US and Swiss maps. Opening the gallery still makes no requests to inactive map providers.

### Fixed

### Removed

## [2.0.33] - 2026-12-27

### Added

### Changed

### Fixed

- Your location and direction of travel are now clear at every zoom level. The dot stands out on light, dark and satellite maps, and an arrow of constant size replaces the direction cone.
- The direction of travel now also appears at walking pace when the device doesn't report a heading, and stays visible for 10 seconds after you stop.
- The location dot and direction arrow are no longer covered by the line of a calculated route.
- The place search tests for the production build pass again. They now use the current openrouteservice address.

### Removed

## [2.0.32] - 2026-12-24

### Added

### Changed

### Fixed

- Deployments no longer fail after a dependency update or when two changes are merged close together. The version bump, deploy and release now happen in one run.

### Removed

## [2.0.31] - 2026-12-24

### Added

- Four base maps work without an API key. Choose MtbMap, USGS Topo (US only), SWISSIMAGE (Switzerland) or BKG TopPlusOpen (Germany).

### Changed

- Map style is now a gallery. Each map has an illustrated preview of the same landscape, so you can compare styles before switching. Previews load no map tiles.
- Map style shows the current map in the main menu and indicates which map is loading.

### Fixed

- Repeated taps during a map switch or recovery no longer start competing requests. Keyboard focus returns to the menu button after a successful switch.

### Removed

## [2.0.30] - 2026-12-13

### Added

- Reverse a route from the map summary or the Routing panel. The start and destination swap, stops run in reverse order, and the route recalculates.
- The nearby places panel has Route from here and Route to here buttons that use the tapped spot as the routing start or destination.

### Changed

- GPS centering opens at zoom 18 or closer. The map follows new fixes with a shorter animation and keeps tracking through temporary signal loss.
- Internal simplification with no change in behavior: favorite storage shares one IndexedDB write helper, the location tracker shares its geometry helpers, the map bootstrap restores style overlays from one function, settings import/export reuses the store's elevation-field logic, and place search, routing drag and the favorites Escape handling drop duplicated code.

### Fixed

- Switching base maps no longer stacks duplicate hover and click listeners on favorite pins.
- Escape no longer cancels the favorite flow when no flow is open and the name dialog element is absent.

### Removed

## [2.0.29] - 2026-12-13

### Added

### Changed

- Settings import and export share the favorite store's elevation-field handling.

### Fixed

- Switching base maps no longer stacks duplicate hover and click listeners on favorite pins.
- Escape no longer cancels the favorite flow when no flow is open and the name dialog element is absent.

### Removed

## [2.0.28] - 2026-12-10

### Added

- The nearby places panel has Route from here and Route to here buttons that use the tapped spot as the routing start or destination.

### Changed

- Internal simplification with no change in behavior: favorite storage shares one IndexedDB write helper, the location tracker shares its geometry helpers, the map bootstrap restores style overlays from one function, and place search, routing drag and the favorites Escape handling drop duplicated code.

### Fixed

### Removed

## [2.0.27] - 2026-12-10

### Added

- The nearby places panel has Route from here and Route to here buttons that use the tapped spot as the routing start or destination.

### Changed

### Fixed

### Removed

## [2.0.26] - 2026-12-08

### Added

- Route legs show distance and estimated travel time. Walking routes also show an out-and-back time adjusted for ascent and descent.
- The DIN 33466 link explains hiking time estimates and SAC grades T1–T6. It notes the method is the Austrian and German standard, deliberately conservative, and that fit hikers are typically 15–25% faster.

### Changed

- Route point lists use labels in place of coordinates. Every selected point can be removed with a touch-friendly trash button.
- The hiking time guide is now a controller factory with unit tests. The timing method name is defined once on the timing profile.

### Fixed

### Removed

## [2.0.25] - 2026-11-27

### Added

### Changed

- Upgraded runtime dependencies: `maplibre-gl` 6.4.1 → 6.19.0, `pmtiles` 4.4.0 → 4.5.0, `pocketbase` 0.27.3 → 0.28.2.
- Upgraded dev dependencies: `@playwright/test` 1.58.2 → 1.65.1, `vitest` and `@vitest/coverage-v8` 5.0.5 → 5.1.1, `vite` 8.3.4 → 8.3.8, `jsdom` 29.0.1 → 29.1.1, `fake-indexeddb` 6.2.5 → 6.2.8.

### Fixed

### Removed

## [2.0.24] - 2026-11-25

### Added

- End-to-end tests for the main user flows: adding, reloading and deleting a favorite; shared location links; the default base map, its persistence and the revert when a style fails to load; and the Settings export/import round trip with import errors. They stub all third-party requests and run offline.
- The e2e suite now runs in Chromium as well as Firefox (`--project=firefox` / `--project=chromium` to pick one).

### Changed

- The default base map is now OpenFreeMap Liberty (previously OpenStreetMap). A base map you have already picked is still restored on load.

### Fixed

- Routing, place search and nearby-place lookup work again. openrouteservice shut down `api.openrouteservice.org` on 2026-11-24 (it now returns 410 without CORS headers, which browsers reported as a CORS error). Requests now go to `api.heigit.org`, and the Content Security Policy allows the new host.

### Removed

## [2.0.23] - 2026-11-15

### Added

### Changed

### Fixed

### Removed

## [2.0.22] - 2026-11-10

### Added

### Changed

### Fixed

### Removed

## [2.0.21] - 2026-11-10

### Added

### Changed

- Dock desktop map-click details to a full-height left sidebar and map controls to a full-height right sidebar, with scrollable content and unobstructed map tools. Keep mobile bottom sheets.

### Fixed

### Removed

## [2.0.20] - 2026-11-09

### Added

- Search for places by name in the menu and jump to a result on the map.
- Click the map to see nearby places in a bottom panel. Clear search to remove results and pins.

### Changed

- Added place-search privacy details.

### Fixed

### Removed

## [2.0.19] - 2026-11-08

### Added

### Changed

- Documented the routing request lifetime rules and acceptance checks for stale results, recalculation, and delayed location lookups.

- Condensed `CLAUDE.md` into verified repository conventions, test commands, and map/PWA integration gotchas.

### Fixed

- Updated deployment dependency installation and version staging for the pnpm lockfile, retaining main’s test dependency security upgrades.

- Reconciled routing request lifetime guards with the route summary sheet and slope-aware travel times when merging main into PR #30.

- Prevent stale routing results and delayed location callbacks from overwriting newer selections or cleared/closed routing; clear previous geometry and summary consistently on profile changes.

### Removed

## [2.0.18] - 2026-11-08

### Added

### Changed

- Documented the routing request lifetime rules and acceptance checks for stale results, recalculation, and delayed location lookups.

- Condensed `CLAUDE.md` into verified repository conventions, test commands, and map/PWA integration gotchas.

### Fixed

- Updated deployment dependency installation and version staging for the pnpm lockfile, retaining main’s test dependency security upgrades.

- Reconciled routing request lifetime guards with the route summary sheet and slope-aware travel times when merging main into PR #30.

- Prevent stale routing results and delayed location callbacks from overwriting newer selections or cleared/closed routing; clear previous geometry and summary consistently on profile changes.

### Removed

## [2.0.17] - 2026-10-27

### Added

### Changed

- Mountain-bike riding time (#28): Mountain-bike routes previously showed the ORS time, which ignores climbing. They now show a slope-aware riding time calculated on the device, labelled "Riding time (est.)": distance ÷ 18 km/h + ascent ÷ 750 m/h, with descent adding no time. It is moving time only, without breaks. The constants were fitted to one recorded mountain-bike ride analysed in 200 m segments (16.5 km, 412 m up, 88 min including slow sections); against that ride's strict moving time (82 min) the estimate is about 10% conservative. The calculator lives in `src/js/map/riding-time.js`. If ORS returns no ascent, the sheet and the Routing panel fall back to the ORS time labelled "est.". Hiking and Walking keep DIN 33466.

### Fixed

### Removed

## [2.0.16] - 2026-10-27

### Added

- Route Summary Sheet (#23): after a route is calculated, its type (with a walker or bike icon), distance and time appear in a dark glass sheet. On phones it is a 64px bar docked at the bottom; on desktop it is a 320px card at the bottom-left, narrowing to `min(320px, 100vw − 448px)` to clear the open menu. The sheet UI lives in its own module, `src/js/map/route-summary-sheet.js`. It hides while a route is loading, on failure, on Clear and when the Routing panel closes. The × hides it but keeps the route, and it comes back on the next route or when the Routing panel reopens.
- DIN 33466 hiking time (#24): Hiking and Walking routes now show a slope-aware time calculated on the device ("Hiking time (DIN 33466)"), plus total ascent and descent (↑ m / ↓ m). ORS directions are requested with `elevation: true`. Mountain-bike routes keep the ORS time labelled "est."; if ORS returns no ascent/descent, the sheet falls back to the ORS time and hides the ↑/↓ row. The Routing panel's time line shows the same duration and label as the sheet.
- Expandable Route Summary Sheet (#25): on phones, tap the handle or the summary row, or swipe it up or down (about 30px), to expand or collapse the sheet. The toggle reports `aria-expanded`. The expanded sheet lists Start / Stop n / Destination with their coordinates, colour-coded green, blue and red like the route pins, below the ↑/↓ ascent/descent row. Each new route starts collapsed. On desktop the card is always expanded, the toggle is hidden, and header clicks don't change the expand state.
- Route Summary Sheet actions (#26): **Fit route** zooms the map to the route bounds. On phones its bottom padding is the sheet's current height plus a 40px margin, so the sheet doesn't cover the route; on desktop it uses the 40px margin only. Route bounds are computed with a loop, so very long routes can't overflow the call stack. **Edit** opens the control menu on the Routing section. **Clear** removes the route, the pins and the sheet, the same as the panel's "Clear route" button. The map fits to each newly calculated route automatically, but not when the route is drawn again after a base-map style change. On phones the actions show when the sheet is expanded; on desktop they always show.

### Changed

- Bottom-docked map controls (re-center, compass, location, attribution, status toast) and the PWA install banner move up while the Route Summary Sheet is visible, following its current height when it expands.
- `.gitignore` now excludes personal activity recordings (`*.tcx`, `*.gpx`, `*.fit`) so GPS tracks with heart-rate data can't be committed by accident.
- Route pin colours are now shared CSS custom properties (`--route-pin-start`, `--route-pin-stop`, `--route-pin-destination`), so the summary point list matches the map pins.

### Fixed

- Dev-dependency security advisories: upgraded `vitest` and `@vitest/coverage-v8` from 4.1.11 to 5.0.5 (GHSA-qxg6-89mg-rqv8, GHSA-xp26-3454-mjgp) and bumped the transitive `undici` past 7.30.0 (GHSA-4qv8-2p9j-2685, GHSA-f72v-6w45-q472, GHSA-xjj6-f33q-929c). `npm audit` now reports 0 vulnerabilities. No runtime dependencies changed.

### Removed

- The white MapLibre route summary popup at the destination, and its popup CSS.

## [2.0.15] - 2026-10-27

### Added

### Changed

- Refreshed `CLAUDE.md`: corrected module locations (`baseMapConfigs`, `setBaseLayer()`), removed references to deleted files, added test commands, issue-tracker workflow, and API-key/privacy notes.

### Fixed

### Removed

## [2.0.14] - 2026-10-26

### Added

### Changed

### Fixed

### Removed

## [2.0.13] - 2026-10-26

### Added

- Routing now shows a dismissible map popup after successful route generation with distance, duration, start/destination coordinates, and stop count.

### Changed

### Fixed

### Removed

## [2.0.12] - 2026-09-11

### Added

### Changed

### Fixed

### Removed

## [2.0.11] - 2026-09-11

### Added

### Changed

### Fixed

### Removed

## [2.0.10] - 2026-09-11

### Added

### Changed

### Fixed

### Removed

## [2.0.9] - 2026-09-11

### Added

### Changed

### Fixed

### Removed

## [2.0.8] - 2026-09-11

### Added

### Changed

### Fixed

### Removed

## [2.0.7] - 2026-09-11

### Added

### Changed

### Fixed

### Removed

## [2.0.6] - 2026-09-10

### Added

### Changed

### Fixed

### Removed

## [2.0.5] - 2026-09-10

### Added

### Changed

### Fixed

- lftp deploy fixed

### Removed

## [2.0.4] - 2026-09-10

### Added

### Changed

### Fixed

- Routing controls remain reachable for long routes through scrollable menu content.

### Removed

## [2.0.3] - 2026-09-10

### Added

### Changed

### Fixed

### Removed

## [2.0.2] - 2026-09-10

### Added

### Changed

### Fixed

### Removed

## [2.0.1] - 2026-09-10

### Added

- Documented nginx security-header configuration for the production host in `doc/deploy/nginx-security-headers.conf`.
- Security review report covering application code, dependencies, and deployment (`doc/security/security-review-2026-09-10.md`).

### Changed

- Made the menu's Maphop installation action a compact secondary control.
- Documented the public tile/routing API keys and the PocketBase token storage as accepted risks in the product spec.
- Corrected the product spec's privacy section to disclose the cookieless Umami analytics script.
- Security-header regression test now asserts against the tracked nginx configuration instead of the removed `_headers` file.

### Fixed

- Hardened browser security policies, deployment certificate checks, and dependency security updates.
- Resolved all remaining dependency advisories; `npm audit` now reports zero vulnerabilities.
- Added the missing `form-action` restriction to the Impressum page security policy.
- Routing made no request on the deployed site: the CI build ran without `VITE_*` keys, so Vite inlined an empty API key. The deploy workflow now passes the Thunderforest and OpenRouteService keys from repository secrets.
- Restored FTPS certificate verification on deploy by connecting through the hostname on the server's TLS certificate (`FTP_HOST` secret); the earlier failure was a hostname mismatch, not an invalid certificate.

### Removed

- Dead `_headers` file, which the nginx host ignored while serving it publicly.

## [2.0.0] - 2026-09-10

### Added

- Online walking and hiking route planning with start, destination, and multiple intermediate stops.
- Numbered, draggable route pins; start is green, intermediate stops are blue, and destination is red.
- Route distance and estimated travel time in the routing view.

### Changed

- Map controls now open as a focused full-screen workspace, with full-screen category views for Location, Favorites, Routing, and Maps.
- Selecting a route location temporarily closes the menu and returns directly to Routing after the map point is chosen.

### Fixed

- Routing controls remain reachable for long routes through scrollable menu content.

### Removed

- Redundant Route action from the Routing view.

## [1.6.12] - 2026-09-10

### Added

### Changed

### Fixed

### Removed

- Redundant Route action from the Routing view.

## [1.6.11] - 2026-09-10

### Added

### Changed

### Fixed

### Removed

## [1.6.10] - 2026-09-07

### Added

### Changed

### Fixed

### Removed

## [1.6.9] - 2026-09-07

### Added

### Changed

- Transparency to map attribution

### Fixed

### Removed

## [1.6.8] - 2026-09-07

### Added

- Toggle gps on / off added to lower right of main map for improved UX.

### Changed

### Fixed

### Removed

## [1.6.7] - 2026-08-17

### Added

### Changed

- Product spec updated (v1.15): Favorites menu now shows name and elevation only; map pin popup shows name, elevation, latitude, and longitude on hover/click.
- Favorites menu now omits coordinates and shows elevation only when available; map pin popups show name, elevation, latitude, and longitude on hover/click.

### Fixed

### Removed

## [1.6.6] - 2026-08-16

### Added

### Changed

### Fixed

### Removed

## [1.6.5] - 2026-08-16

### Added

### Changed

- PocketBase favorite backup payloads now include the authenticated `user` relation.
- Product spec updated (v1.13): PocketBase first-login upload, remote-first saves, and delete API behavior after auth.
- PocketBase-authenticated favorites now upload existing local records on login, save remotely before local cache writes, and delete remote records before local cache removal.
- Product spec updated: Settings PocketBase login hardening covers password clearing, duplicate-submit prevention, generic auth failures, no raw auth-error logging, CSP `form-action`, and server-side expectations.
- Product spec updated (v1.14): PocketBase login sync now pulls all same-user remote favorites and replaces the local cache after uploading unsynced local rows.
- PocketBase login now pulls all same-user remote favorites and replaces the local IndexedDB cache after uploading unsynced local rows.

### Fixed

### Removed

## [1.6.4] - 2026-08-16

### Added

### Changed

### Fixed

### Removed

## [1.6.3] - 2026-08-16

### Added

- Product spec updated (v1.12): planned optional PocketBase favorite backup with Settings auth, local device ID, and `maphop_favourites` remote create shape.
- Optional PocketBase favorite backup with Settings authentication and local device ID registration.

### Changed

- Favorite saves now back up to PocketBase when a valid auth session exists.

### Fixed

- PocketBase backup payloads no longer include partial elevation metadata without an elevation value.

### Removed

## [1.6.2] - 2026-08-16

### Added

### Changed

### Fixed

- Map page CSP now allows Open-Meteo elevation and PocketBase favorite backup requests.

### Removed

## [1.6.1] - 2026-08-16

### Added

### Changed

### Fixed

### Removed

## [1.6.0] - 2026-08-16

### Added

- Favorite elevation capture on save.

### Changed

- Favorites import/export preserves elevation metadata.

## [1.5.7] - 2026-05-16

### Added

### Changed

### Fixed

### Removed

## [1.5.6] - 2026-05-16

### Added

### Changed

### Fixed

### Removed

## [1.5.5] - 2026-05-12

### Added

### Changed

### Fixed

### Removed

## [1.5.4] - 2026-05-12

### Added

- CI/CD auto version bump: every push to main increments the patch version automatically; manual `workflow_dispatch` lets you choose patch / minor / major via a dropdown. The bump commit also renames `[Unreleased]` to the new version in CHANGELOG.md and inserts a fresh empty `[Unreleased]` section.

### Changed

- meta mobile-web-app-capable


## [1.5.2] - 2026-05-12

## Changed

- CSP updated on all three pages (`index.html`, `settings.html`, `impressum.html`) to allow `https://analytics.gomogi.com` in `script-src` and `connect-src`, unblocking Umami's `/api/send` beacon.
- Umami script tag added to `impressum.html` (was missing while the CSP fix was applied).

## [1.5.1] - 2026-05-12

### Added
- Optional Thunderforest Transport base map

### Changed
- Impressum: corrected "Cookies und Tracking" section — Umami Analytics is used (privacy-friendly, no cookies, no personal data) and is now disclosed; no-contact-form statement added; GDPR rights paragraph updated; date updated to Mai 2026.

## [1.5.0] - 2026-04-05

### Added
- Optional Thunderforest Outdoors base map support behind the build-time env var `VITE_THUNDERFOREST_API_KEY`; the menu option is hidden when no key is configured.

### Changed
- Base-map registry now builds provider definitions from env-backed config instead of hardcoding third-party credentials, and `.env*` files are ignored correctly.
- README updated to document the shared location recipient experience (pin marker and banner).
- README and product spec now document the optional Thunderforest setup and the client-side key visibility limitation for browser tile layers.
- Product spec updated (v1.10): base-map selection, CSP/referrer notes, constraints, success criteria, and test counts now reflect optional Thunderforest Outdoors support.
- Product spec updated (v1.9): new §4.9 for shared location receiver experience; §4.5, §4.8, §5 Flow 11, §6 component inventory, §8 localStorage list, and §9 success criteria updated to reflect v1.4.0 shipped behavior.
- Product spec restructured for LLM token efficiency: removed ToC, merged behavior/acceptance-criteria, compacted testing section, added Quick Index.
- Refactor: extracted `MSG_INDEXEDDB_UNAVAILABLE` constant in `favorites-panel.js` to deduplicate 4 identical string literals.
- Favorites map overlay popup now uses black text for contrast and is offset upward so it clears the pin marker.

## [1.4.0] - 2026-04-03

### Added
- **Shared location pin**: when the page loads with a shared location URL, a pin marker is shown at the center of the map highlighting the shared spot.
- **Shared location banner**: a top banner appears on shared location load with "Add to Favorites" (saves the pinned spot directly to favorites) and a dismiss button (removes pin and banner).

### Changed
- **Pin icon size**: favorites and shared location pins are now 30% larger (31×42 px rendered, up from 24×32 px).

## [1.3.0] - 2026-04-03

### Added
- **Favorite share links**: each saved favorite now includes a share action that generates a deep link to the exact saved location, suitable for native sharing targets like WhatsApp or copying as a URL.

### Changed
- **README refresh**: updated the project README to match the shipped app behavior, including the crosshair-based favorite flow, favorite sharing, favorites map overlay, GeoJSON backup, and current test coverage.
- **Favorite save flow**: adding a favorite now enters a map-selection mode with a centered crosshair so the user can pan and zoom before saving the current center point.
- **Favorite naming UI**: replaced the browser prompt with a compact centered modal shown after location selection, keeping the map interaction and naming steps separate.
- **Shared location startup**: the map now reads `lat`, `lng`, and optional `z` query parameters on page load and opens directly at the shared location when present.
- Product spec updated (v1.8): favorites sharing, deep-link startup behavior, architecture, component inventory, and test counts now reflect the share URL flow.

## [1.2.0] - 2026-04-03

### Added
- **Favorites GeoJSON export**: export now produces a standard GeoJSON `FeatureCollection` (RFC 7946) downloaded as `maphop-favorites-YYYY-MM-DD.geojson`, loadable directly in QGIS, geojson.io, and other GIS tools.
- **Favorites map overlay**: "Show on Map" toggle in the Favorites section renders all saved favorites as green pin markers on the live map; hovering over a pin shows a popup with the favorite's name; toggle state persists across sessions via `localStorage`.
- **Multi-format import**: favorites import now accepts GeoJSON `FeatureCollection` files (`.geojson` or `.json`) in addition to the legacy `maphop-favorites` envelope and raw JSON arrays. Import also accepts `.geojson` file extension.
- Comprehensive README with user introduction, feature table, how-to-use guide, screenshot placeholder, and developer build/deploy instructions.
- Product spec updated (v1.6): §4.6 updated to reflect GeoJSON export format with import format table; new §4.8 Favorites Map Overlay; §3 Architecture module table and data flow updated; §5 Flow 9 updated, Flow 10 added; §6 component inventory updated; §9 success criteria updated.

### Changed
- Favorites export status toast updated to "Favorites exported as GeoJSON."

### Fixed
- Location accordion section toggle (`locationSectionToggle`) was not wired up in `dom.js` and therefore could not be expanded or collapsed; added it to `menuSectionToggleElements` alongside the Favorites and Maps toggles.

## [1.1.0] - 2026-03-28

### Added
- Last-used base map is persisted to `localStorage` (`maphop-base-layer`) and restored on page reload; falls back to Bergfex OSM if the saved key is missing or invalid.
- Product spec updated (v1.5): §4.2 adds persistence table, updated behavior and acceptance criteria; §8 localStorage note now lists both keys; §9 adds base map persistence success criterion.
- Architecture code map: `doc/architecture/code-map.md` now provides a low-context index of entrypoints, controller ownership, and test locations for faster human and AI navigation.
- Compass button now also appears when the map is tilted (pitch > 0); clicking it resets both bearing and pitch to zero (full 2D north view) in a single animated transition.
- Product spec updated (v1.4): §4.3 notes Location section is a collapsible accordion defaulting to closed; §4.8 menu location updated to Location section; §4.9 Compass expanded to cover pitch visibility and pitch reset; §5 Flow 5 updated; §6 terrain toggle position and section toggle description updated; §9 compass criterion updated.
- Compass button: appears bottom-left when the map is rotated away from north; needle rotates to indicate north direction; tap resets bearing to north with animation. `maxPitch: 85` allows full 3D tilt via right-click drag (desktop) or two-finger gesture (touch).
- Re-center button: appears when the user pans away from their location while tracking is active; tapping it flies the map back to the current position and hides the button. The map no longer auto-follows after a manual pan until re-center is pressed.
- Product spec updated (v1.3): added §4.4 Map Attribution Widget, §4.8 3D Terrain, §4.9 Compass & Map Orientation; updated §4.1 (maxPitch 85, rotation re-enabled), §4.2 (attribution per config), §4.3 (follow mode / re-center button), §2 Tech Stack (PMTiles), §6 Component Inventory, §7 Security (CSP), §9 Success Criteria; added Flows 4–8; Future Considerations updated.
- Map attribution widget: small © button bottom-right opens a panel showing the active base map's attribution with links; updates automatically when switching base maps or toggling terrain; closes on outside click.
- 3D Terrain toggle in the Maps menu section: enables MapLibre native terrain exaggeration (DEM from Mapterhorn via `tiles.mapterhorn.com`, terrarium encoding, PMTiles protocol) with a pre-rendered hillshade overlay from `basemap.at` (`bmapgelaende/grau`), tilts the map to 45° pitch when enabled, and returns to flat view when disabled. Terrain survives base-map style switches.

- Vitest unit test suite (`npm test`) covering `favorite-transfer.js`, `favorite-store.js`, and `LocationTracker` — 46 tests
- Playwright e2e test suite (`npm run test:e2e`) covering map page, settings page, impressum page, and inter-page navigation — 12 tests using Firefox
- `vitest.config.js` and `playwright.config.js` at project root
- `npm run test:watch` and `npm run test:coverage` scripts
- Product spec updated (v1.2): testing tools added to Tech Stack, `tests/` directory added to Architecture file structure, new Testing subsection in Non-Functional Requirements covering both suites with design rationale, two test-pass criteria added to Success Criteria

### Changed
- Refactored `src/js/maphop.js` into a thin bootstrap and extracted map-page responsibilities into focused controllers under `src/js/map/` for base-layer switching, terrain, attribution, menu state, install prompts, DOM lookup, status toast handling, and favorites UI.
- Base map definitions now live in `src/js/map/base-map-registry.js` as the single source of truth for styles and structured attribution metadata.
- Attribution rendering now uses explicit DOM node creation instead of HTML-string injection, reducing future XSS risk if provider configuration becomes user-editable.
- Unit coverage expanded to 69 tests with controller-level coverage for attribution rendering, base-layer rollback behavior, terrain lifecycle, install prompt handling, and menu state.
- Product spec updated (v1.4) to document the modular map-page architecture, code-map maintenance rule, structured attribution rendering, and updated validated test counts.

## [1.0.2] - 2026-03-28

### Added
- JSON export and import actions for favorites with a dedicated transfer module
- A dedicated settings page for favorites backup and future map source configuration
- Location follow mode: map automatically pans to keep the user centered after the initial position fix
- Heading cone now renders as a 6-band gradient, deep opaque blue at the location dot fading to near-transparent pale blue at the tip
- Service worker (`sw.js`) with network-first cache strategy enabling offline use and satisfying PWA installability requirements
- Android/Chrome install banner driven by `beforeinstallprompt` with Install and Dismiss buttons
- iOS Safari install hint ("Tap Share → Add to Home Screen") with 7-day localStorage snooze so users can install at a later time
- Content Security Policy meta tag on all three pages, explicitly allowlisting each tile provider in `connect-src` and `img-src`
- `Referrer-Policy: no-referrer` on all pages to prevent tile providers seeing the page URL
- `_headers` file for static hosting with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy`, and `X-XSS-Protection: 0`

### Changed
- Extracted all geolocation tracking, geo-math helpers, and map overlay management into a dedicated `location-tracker.js` module (`LocationTracker` class)
- Split favorites transfer logic out of the main map module into `favorite-transfer.js`
- Moved favorites import and export controls out of the live map menu and into the settings page
- Shared favorites IndexedDB access through `favorite-store.js` used by both the map page and settings page
- Unified settings and legal pages behind a shared app-style header, footer, and navigation pattern
- Refreshed product spec (`doc/spec/product-spec.md`) to cover new modules, PWA install flows, security model, and follow-mode tracking

### Fixed
- Service worker was registered at the wrong path (`/mymap/sw.js`); corrected to `/sw.js` matching the root deployment base
- Manifest `id` field was `/mymap/` but app scope is `/`; corrected for consistent PWA identity
- `[hidden]` attribute overridden by `display: flex` on install banners; added `[hidden] { display: none !important }` reset
- Hardened favorites import with strict JSON validation, 64 KB file size cap, and duplicate skipping
- Removed plain-text email exposure from the legal page; replaced with reveal-on-click obfuscated display

## [1.0.1] - 2026-03-24

### Added
- Esri Satellite imagery as a new base map option
- Version label in the menu footer, dynamically read from package.json
- Vite build system with dev server, production build, and preview commands
- GitHub Actions workflow for automated FTP deployment via lftp
- `.gitignore` for node_modules, dist, IDE files, and env files
- `CLAUDE.md` for Claude Code guidance
- New maphop app logos in `src/images/` (72, 128, 144, 192, 512px)
- Product specification document in `doc/spec/product-spec.md`

### Changed

- Updated `index.html` favicon and apple-touch-icon to use new maphop logos
- Updated `manifest.webmanifest` icons to reference new logos and include all available sizes
- Updated the mobile menu so Favorites and Maps each scroll within their own section while Location stays fixed
- Added collapsible Favorites and Maps sections in the mobile menu
- Added an Impressum/Datenschutz link to the bottom of the menu and converted `src/impressum.html` into a styled standalone legal page
- Added a `Maphop` title in the menu header that appears to the left of the hamburger button only while the menu is open
- Left-aligned the `Maphop` header title within the open menu
- Updated the Vite build config to emit both the main app page and `src/impressum.html`

[Unreleased]: https://github.com/mdiener21/maphop/compare/v1.6.0...HEAD
[1.6.0]: https://github.com/mdiener21/maphop/compare/v1.5.7...v1.6.0
[1.5.7]: https://github.com/mdiener21/maphop/compare/v1.5.6...v1.5.7
[1.5.0]: https://github.com/mdiener21/maphop/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/mdiener21/maphop/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/mdiener21/maphop/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/mdiener21/maphop/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/mdiener21/maphop/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/mdiener21/maphop/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/mdiener21/maphop/releases/tag/v1.0.1
