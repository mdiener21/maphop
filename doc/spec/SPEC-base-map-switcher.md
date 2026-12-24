# Base map switcher — V1

**Implemented for [#47](https://github.com/mdiener21/maphop/issues/47).** This specification covers [Base Map Selection](product-spec.md#42-base-map-selection), [Flow 6](product-spec.md#flow-6-base-map-switch) and the [component inventory](product-spec.md#component-inventory). See the [scope](capability-map.md).

## Objective

Help someone planning a walk, ride or drive choose a useful map at a glance. They should be able to compare how each style depicts the same place before requesting any tiles from another provider.

## Current behavior

**Map style** opens a list of provider names. The main menu shows a generic description even after the user picks a style. Maphop saves a successful choice and attempts to restore the previous map on failure. The live registry already includes both Thunderforest styles, though the product spec lists only Outdoors.

## User experience

Show the active provider name directly under **Map style** in the main menu. Inside, keep the existing Back and Close controls above a single scrolling area. Give the preview gallery one accessible group name, **Base maps**.

Draw one small, fictional Alpine valley. A bridge crosses a river bend near a village, with a trail climbing the wooded slope. Keep the bridge and river in the same position in every illustration so the eye can compare details across styles. Use original local artwork that stays legible at thumbnail size.

| Style | What stands out in the preview |
| --- | --- |
| OpenStreetMap | Warm main road, white side streets and village blocks |
| Bergfex OSM | Forest edge, footpaths and a marked ridge trail |
| OpenFreeMap Liberty | Pale street network, clear blue water and light green parkland |
| OpenTopoMap | Fine brown contours following the slope |
| Outdoors | Shaded slopes and a highlighted hiking trail |
| Transport | Bold transit line and stops across the village |
| CyclOSM | Blue cycling route over the bridge |
| Esri Satellite | Textured tree canopy, fields and rooftops |
| basemap.at Grau WMTS | Grayscale terrain and crisp road edges |
| MtbMap | Color-coded singletrack, switchbacks and a ridge crossing |
| USGS Topo · US only | Brown contour lines, blue streams and a survey grid |
| SWISSIMAGE · Switzerland | Aerial view with sharp field boundaries, shadows and rooftops |
| BKG TopPlusOpen · Germany | Village blocks, bright arterial roads and pale woodland |

Use two columns when the content area has at least 300 CSS pixels. Place the full provider name below the artwork on the existing dark panel. In narrower spaces, use one column with a small preview beside each name. Allow text to wrap. A mint outline and a check mark identify the selected style. Keep keyboard focus visually distinct from selection.

## Additional base maps

Add these four 256-pixel raster sources. Each uses HTTPS without a key. The regional qualifiers in the table above must be visible and included in the accessible name. Keep the choices available wherever the user is browsing. Selecting a regional map preserves the camera and never triggers geolocation.

| Key | Tile template | Maximum source zoom |
| --- | --- | --- |
| `mtbmap` | `https://tile.mtbmap.cz/mtbmap_tiles/{z}/{x}/{y}.png` | 18 |
| `usgs-topo` | `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}` | 16 |
| `swissimage` | `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg` | 20 |
| `topplusopen` | `https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web/default/WEBMERCATOR/{z}/{y}/{x}.png` | 18 |

Use the following credits in the existing attribution widget. Keep them readable and linked on narrow screens.

- **MtbMap** · Show © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors & USGS, matching [MtbMap's data sources](https://www.mtbmap.cz/).
- **USGS Topo** · Show [USGS The National Map](https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer). Use one **US only** entry with the cached REST tiles. The WMS URL describes an alternative way to access the same map. The published maximum scale corresponds to level 16.
- **SWISSIMAGE** · Show [© swisstopo](https://www.swisstopo.admin.ch/en/faq-free-geodata). Use the current Web Mercator imagery, with the zoom range from the [Swiss WMTS capabilities](https://wmts.geo.admin.ch/EPSG/3857/1.0.0/WMTSCapabilities.xml).
- **BKG TopPlusOpen** · Show © [BKG](https://www.bkg.bund.de) (2026) [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), [Datenquellen](https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_topplusopen.html). Follow the [BKG online attribution guidance](https://gdz.bkg.bund.de/index.php/default/wmts-topplusopen-wmts-topplus-open.html). The example year is illustrative. Use the year of the most recent successful BKG tile load. Opening the gallery, failed requests and unrelated styles must leave that year unchanged.

## Success criteria

1. A fresh visit selects OpenFreeMap Liberty. Keep all seven existing built-in maps and add the four specified above once each. Show 11 choices without a Thunderforest key and 13 with one. Only the optional Outdoors and Transport choices depend on that key. Unavailable choices take no space and cannot receive focus. A saved unavailable or invalid key falls back to Liberty.
2. Opening the gallery, scrolling, hovering and moving focus generate no provider requests for previews. Illustrations are decorative. The provider name remains readable if the illustration fails.
3. Each option has a target of at least 48 × 48 CSS pixels. At 320 × 568, 390 × 844, 700 × 768 and 1280 × 720, all choices are reachable without horizontal scrolling or clipped names. Back and Close stay reachable while scrolling. Respect reduced motion.
4. Exactly one available radio is checked. Keyboard users can reach every available choice and activate it with Enter or Space. Escape returns to the main menu with focus on Map style. A second Escape closes the menu and restores focus to the opener.
5. Choosing the current style closes the menu without reloading. While another style loads, indicate the pending choice, prevent overlapping switches and keep the previous style checked. On success, update the check mark, menu subtitle, attribution and saved preference together. Close the menu, return keyboard focus to the opener and announce the result.
6. A load error or 12-second timeout triggers the existing rollback. Keep the prior selection and saved preference, report the failure and allow another attempt. Preserve the map view and restore active terrain, location, favorites and route overlays after a switch or rollback.

## Boundaries

- **Always** preserve provider keys, attribution, the `maphop-base-layer` storage key and existing tile caching rules. Use the same display name in the gallery, menu summary and status message. Keep the shipped product spec and changelog in sync when the feature ships.
- **Ask first** before adding providers beyond the four listed here, dependencies or external assets, or changing deployment or storage behavior.
- **Never** prefetch tiles for artwork, include credentials in previews or send a location to generate a preview.

Allow the four specific HTTPS tile origins in the map page's content security policy. Keep all other pages' policies and the existing opt-in provider settings unchanged. The additions require no new environment variables, credentials or subscriptions.

## Project conventions

The app uses vanilla JavaScript modules, MapLibre GL JS 6 and Vite 8. Keep menu markup in `src/index.html`, styling in `src/css/maphop.css` and DOM lookup in `src/js/map/dom.js`. The provider registry and selection controller live in `src/js/map/base-map-registry.js` and `src/js/map/base-layer-controller.js`. Keep `src/js/maphop.js` focused on wiring.

Use four spaces, camelCase, explicit `.js` import extensions and `const` by default. Follow the existing startup selection in `src/js/maphop.js`.

```js
const initialBaseLayerKey =
    loadBaseLayerPreference(Object.keys(baseMapConfigs)) ?? fallbackBaseLayerKey;
```

## Verification

Use Vitest and jsdom in `tests/unit/` for key availability, selection, pending state, storage and rollback with a fake map and timers. Use Playwright in `tests/e2e/` with the existing third-party network stubs for keyboard and touch flows, request checks, responsive layout and reload behavior in Firefox and Chromium. Inspect the gallery at all four sizes for visual differences between styles and legible focus and selection states.

Check all four tile paths using unequal x and y values. Confirm the USGS template has no filename extension and that BKG appears just once. Verify credits and links after each switch, including a simulated year change between successful BKG tile loads. Confirm previews and inactive sources make no requests to these hosts.

Run these commands from the repository root. The project has no lint script.

| Purpose | Command |
| --- | --- |
| Local preview | `pnpm dev` |
| Focused unit tests | `pnpm exec vitest run tests/unit/base-layer-controller.test.js tests/unit/base-map-registry.test.js tests/unit/menu-controller.test.js tests/unit/osm-policy-compliance.test.js` |
| Browser checks | `pnpm exec playwright test tests/e2e/base-map.spec.js tests/e2e/app.spec.js` |
| Full unit suite | `pnpm test` |
| Production build | `pnpm build` |

## Open questions

None.
