# Maphop

<p align="center">
<img width="192" height="192" alt="maphop-logo-192px-v3" src="https://github.com/user-attachments/assets/f8867a31-bd74-4274-b0ba-dbc28559b3e6" />

</p>

<p align="center">
  A local-first, privacy-first Progressive Web App map viewer — no accounts, no tracking, all data stays on your device.
</p>

<p align="center">
  <a href="https://maphop.eu">🗺️ Live at maphop.eu</a>
</p>

---

## Table of Contents

- [What is Maphop?](#what-is-maphop)
- [Features](#features)
- [How to Use](#how-to-use)
  - [Opening the Map](#opening-the-map)
  - [Switching Map Styles](#switching-map-styles)
  - [Showing Your Location](#showing-your-location)
  - [Saving Favorites](#saving-favorites)
  - [Sharing Favorites](#sharing-favorites)
  - [Showing Favorites on the Map](#showing-favorites-on-the-map)
  - [Backing Up Favorites](#backing-up-favorites)
  - [3D Terrain](#3d-terrain)
  - [Installing as an App](#installing-as-an-app)
- [Screenshot](#screenshot)
- [For Developers](#for-developers)
  - [Prerequisites](#prerequisites)
  - [Local Development](#local-development)
  - [Running Tests](#running-tests)
  - [Building for Production](#building-for-production)
  - [Deploying](#deploying)

---

## What is Maphop?

Maphop is a lightweight map viewer you open in any modern browser. It gives you:

- **Zero setup** — visit [maphop.eu](https://maphop.eu) and the map opens instantly.
- **Complete privacy** — your saved locations live in your browser's IndexedDB only; nothing is sent to a server.
- **Offline support** — a service worker caches the app shell so it loads even without a network connection.
- **Multiple map styles** — compare screenshots of 11 built-in maps, with optional Thunderforest Outdoors and Transport support for self-hosted deployments.

---

## Features

| Feature | Description |
|---------|-------------|
| 🗺️ **Base Maps** | 11 built-in maps: OpenStreetMap, Bergfex OSM, OpenFreeMap Liberty, OpenTopoMap, CyclOSM, MtbMap, Esri Satellite, basemap.at Grau, USGS Topo (US only), SWISSIMAGE (Switzerland) and BKG TopPlusOpen (Germany), plus optional Thunderforest Outdoors and Transport when configured |
| 📍 **Live Location** | Opt-in GPS tracking with an accuracy circle, direction arrow, and follow mode |
| ⭐ **Favorites** | Crosshair-based save flow, local-only storage in IndexedDB, and one-tap return to saved places |
| 🔗 **Favorite Sharing** | Share any saved favorite as a deep link; recipients see a pin marker and a banner to add the spot to their own favorites or dismiss |
| 📌 **Favorites Overlay** | Show all saved favorites as pin markers directly on the map |
| 💾 **GeoJSON Backup** | Export favorites as GeoJSON and import previously saved favorites from Settings |
| 🏔️ **3D Terrain** | Toggle hillshade and terrain exaggeration for a three-dimensional view |
| 🧭 **Compass** | Appears when the map is rotated or tilted; tap to reset to flat north-up view |
| 🥾 **Walking & Hiking Routes** | Online route planning with OpenRouteService, using temporary map clicks or an explicitly requested current location |
| 🔄 **Re-center** | Appears when you pan away from your live location; tap to fly back |
| © **Attribution Widget** | Compact attribution panel for the active base map and terrain sources |
| 📴 **Offline-capable** | Service worker caches the app shell for use without connectivity |
| 📲 **Installable PWA** | Add to your home screen on Android or iOS for a native app feel |
| 🔒 **Privacy-first** | No accounts, no analytics, explicit CSP allowlists for tile hosts, and strict referrer handling on the live map page |

---

## How to Use

### Opening the Map

Visit **[https://maphop.eu](https://maphop.eu)** in any modern browser. The map loads immediately — no sign-up required.

### Switching Map Styles

1. Tap the **☰ hamburger button** (top-right) to open the menu.
2. Open **Map style**, compare the previews and tap a map to switch.
3. Maphop remembers the last base map you used and restores it on the next visit.

Available styles:

- **OpenStreetMap** — classic community-maintained street map
- **Bergfex OSM** — outdoor map with footpaths and hiking trails
- **OpenFreeMap Liberty** — clean, lightweight vector map
- **OpenTopoMap** — topographic contour map, great for hiking
- **Outdoors** — Thunderforest outdoor map for hiking and trail context when enabled by the deployment
- **Transport** — Thunderforest public transport map when enabled by the deployment
- **CyclOSM** — cycling-focused map with route highlights
- **MtbMap** — mountain bike trails and terrain
- **Esri Satellite** — satellite imagery
- **basemap.at Grau** — greyscale Austrian base map
- **USGS Topo** — topographic map, US only
- **SWISSIMAGE** — aerial imagery of Switzerland from swisstopo
- **BKG TopPlusOpen** — official topographic map focused on Germany

### Showing Your Location

1. Open the menu and expand the **Location** section.
2. Tap **Show My Location** to toggle the GPS overlay on or off.
3. Your browser will ask for location permission the first time — location data never leaves your device.

> **Privacy note:** The tile provider can infer your approximate area from the map tiles your device requests.

### Saving Favorites

1. Pan and zoom the map to the view you want to save.
2. Open the menu and expand the **Favorites** section.
3. Tap **Add Favorite**.
4. A crosshair appears in the center of the map; pan or zoom until it sits over the location you want.
5. Tap **Save This Spot**.
6. Enter a name in the centered modal and confirm.
7. Saved favorites appear in the list; tap any one to fly back to that location.

### Sharing Favorites

1. Open the **Favorites** section in the menu.
2. Tap the **share button** beside any saved favorite.
3. On supported devices, Maphop opens the native share sheet so you can send the link through apps like WhatsApp.
4. If native sharing is unavailable, Maphop copies the share URL to your clipboard instead.

Anyone who opens the shared link will land directly on the same location in Maphop. A pin marker appears at the shared spot and a banner at the top of the screen offers two actions: **Add to Favorites** (saves the location straight to their own favorites list) or **✕** to dismiss the pin and banner.

### Showing Favorites on the Map

1. Open the **Favorites** section in the menu.
2. Toggle **Show on Map** on.
3. All saved favorites appear as green pins on the live map.
4. Hover over a pin on desktop to see the favorite name.

### Backing Up Favorites

Open **Settings** from the menu footer to export favorites as **GeoJSON** or import a previously saved favorites file.

### 3D Terrain

1. Open the menu and expand the **Location** section.
2. Tap **3D Terrain** to toggle hillshade and DEM-based exaggeration.
3. The map tilts to 45° automatically; right-click-drag (desktop) or two-finger gesture (touch) adjusts the tilt further.

### Installing as an App

**Android (Chrome):** An install banner appears at the bottom of the screen — tap **Install** to add Maphop to your home screen.

**iOS (Safari):** Tap the **Share** button then **Add to Home Screen**.

Once installed, Maphop opens in full-screen mode and works offline using cached tiles from previous sessions.

---

## Screenshot

![Maphop map view](doc/images/screenshot.svg)

> 💡 Visit the [live demo at maphop.eu](https://maphop.eu) to see the app in action.

---

## For Developers

### Prerequisites

- **Node.js** 20 or later
- **npm** 10 or later (bundled with Node.js 20)

### Local Development

```bash
# Clone the repository
git clone https://github.com/mdiener21/maphop.git
cd maphop

# Install dependencies
pnpm install

# Optional: enable Thunderforest Outdoors locally
printf 'VITE_THUNDERFOREST_API_KEY=your-key-here\n' > .env.local

# Optional: enable place search and walking/hiking routing locally
# Add your own OpenRouteService key locally; never commit it.
printf 'VITE_OPENROUTESERVICE_API_KEY=your-key-here\n' >> .env.local

# Start the Vite dev server with hot-module replacement
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser. Changes to source files in `src/` are reflected immediately without a full reload.

`.env.local` is gitignored. Do not commit personal API keys.

If you enable Thunderforest Outdoors, keep in mind that this is a browser-rendered tile layer: the key stays out of the repository, but it is still visible to users of a deployed build. Restrict the key in your Thunderforest account to the intended domains and usage limits.

Routing and place search use the same browser-rendered configuration. A `VITE_` value is included in a client build, so use a domain-restricted, quota-limited key; use a server-side proxy if the credential must remain secret.

Open the map menu and enter a place name, such as “WU Wien”. Press Enter or the search button, then select a match to close the menu and zoom to its pin. Search uses openrouteservice's hosted Pelias geocoder with OpenStreetMap data; it requires a configured key and a network connection. Queries are sent only on submission, with no autocomplete or persistent search history. Query and results remain available while the page stays open.

Matches depend on ORS's indexed data and ranking. Live verification on 2026-11-09 returned campus-related places for “WU Wien”, but not the university itself; the full German name also did not return the university. The app displays provider results without adding local name aliases.

Use the × button in the search field to clear the query, results, and map pin. Deleting the entire query also removes the pin. Clearing cancels any pending search and leaves the current map view in place.

Click or tap the map to inspect up to three nearby OSM places within about 100 metres. A bottom panel styled like the routing summary shows their names, addresses, and available distances, without moving the map. Close or Clear removes the panel and pin. Each new click replaces the previous lookup; route/favorite selection and existing markers retain their own click actions. Clicked coordinates are sent to openrouteservice only for these explicit lookups and are not saved as search history.

### Refreshing map previews

Run `node scripts/capture-map-previews.js` with Playwright Chromium installed to capture all configured styles. To refresh specific styles, pass their keys, for example `node scripts/capture-map-previews.js osm swissimage`. This manual step contacts the live map providers. The app and tests use the saved previews.

Review the 400 × 176 WebP files in the printed `.playwright/` folder before copying them into `src/images/base-map-previews/`. Check the preview credits in `src/index.html`, including the BKG capture year, when replacing images.

### Running Tests

```bash
# Run unit tests once
pnpm test

# Run unit tests in watch mode (re-runs on file save)
pnpm test:watch

# Run unit tests with a V8 coverage report
pnpm test:coverage

# Run end-to-end tests in Firefox and Chromium (first: pnpm exec playwright install firefox chromium)
pnpm test:e2e

# ...or in one browser
pnpm test:e2e --project=firefox
```

Unit tests live in `tests/unit/` and currently cover attribution rendering, base-layer switching, install prompts, menu state, favorites transfer/store logic, location tracking, terrain lifecycle, and share-link helpers. End-to-end tests live in `tests/e2e/` and cover page structure and navigation plus the main user flows: adding, reloading and deleting a favorite, opening a shared location link, base map default/persistence/failure revert, and the Settings export/import round trip. They stub all third-party network requests, so they run offline.

### Building for Production

```bash
pnpm build
```

The production-ready static site is output to the `dist/` directory. You can preview it locally before deploying:

```bash
pnpm preview
```

Open [http://localhost:4173](http://localhost:4173) to verify the built output.

### Deploying

Maphop is a **fully static site** — `dist/` contains only HTML, CSS, JavaScript, and assets. You can host it on any static file host (Netlify, Vercel, GitHub Pages, a plain FTP server, etc.).

**Automated deployment** is handled by the GitHub Actions workflow in `.github/workflows/deploy.yml`. On every push to `main` it:

1. Runs `pnpm install` to install dependencies.
2. Runs `pnpm build` to produce `dist/`.
3. Uploads `dist/` to the configured FTP host via `lftp`.

To use the workflow you need two repository secrets:

| Secret | Description |
|--------|-------------|
| `FTP_USER` | FTP username for your hosting account |
| `FTP_PASSWORD` | FTP password for your hosting account |

For a manual deployment, copy the contents of `dist/` to the `public_html/` (or equivalent) directory on your web server.

> **Service worker path:** The service worker is registered at the root (`/sw.js`). Ensure your hosting configuration serves the app from `/` and does not rewrite the service worker URL.

---

## License

[ISC](LICENSE)
