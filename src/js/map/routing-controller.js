import { estimateHikingDuration } from "./hiking-time.js";
import { renderRouteDuration } from "./hiking-time-guide.js";
import { estimateRidingDuration } from "./riding-time.js";
import { createRouteSummarySheet } from "./route-summary-sheet.js";
import { createTrashIcon } from "./trash-icon.js";

const routeSourceId = "walking-route";
const routeOutlineLayerId = "walking-route-outline";
const routeLineLayerId = "walking-route-line";
const fitMarginPx = 40;
const selectionPrompt = "Tap a location on the map.";
const offlineMessage = "Routing needs an internet connection.";

// Slope-aware on-device timings (ORS ignores slope). `estimate` returns seconds, or null
// when ORS returned no usable elevation, in which case the ORS estimate is shown instead.
const din33466Timing = {
    label: "Hiking time",
    method: "DIN 33466",
    estimate: ({ distance, ascent, descent }) => (hasElevation({ ascent, descent })
        ? estimateHikingDuration({ distanceMeters: distance, ascentMeters: ascent, descentMeters: descent })
        : null)
};
const ridingTiming = {
    label: "Riding time (est.)",
    estimate: ({ distance, ascent }) => (Number.isFinite(ascent)
        ? estimateRidingDuration({ distanceMeters: distance, ascentMeters: ascent })
        : null)
};
const orsTiming = { label: null, estimate: () => null };

// ORS profiles offered in the Routing panel, with the timing used for each.
const routeProfiles = {
    "foot-hiking": { label: "Hiking", icon: "foot", timing: din33466Timing },
    "cycling-mountain": { label: "Mountain bike", icon: "bike", timing: ridingTiming },
    "foot-walking": { label: "Walking", icon: "foot", timing: din33466Timing }
};

function emptyRoute() {
    return { type: "FeatureCollection", features: [] };
}

function formatDistance(meters) {
    return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

function formatDuration(seconds) {
    const minutes = Math.round(seconds / 60);
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function hasElevation({ ascent, descent }) {
    return Number.isFinite(ascent) && Number.isFinite(descent);
}

function profileInfo(profile) {
    return routeProfiles[profile] ?? { label: profile, icon: "foot", timing: orsTiming };
}

// `label` is null for the ORS estimate, which reads as "… est." on its own.
function formatRouteTime(profile, { distance = 0, duration = 0, ascent, descent }) {
    const { timing } = profileInfo(profile);
    const seconds = timing.estimate({ distance, ascent, descent });
    if (seconds !== null) {
        return { label: timing.label, value: formatDuration(seconds), method: timing.method };
    }
    return { label: null, value: `${formatDuration(duration)} est.` };
}

function routeTotals({ summary, ascent, descent }) {
    return { ...summary, ascent, descent };
}

function routeLegs(profile, properties, pointCount) {
    if (!properties || pointCount < 2) return [];
    const segments = properties.segments?.length
        ? properties.segments
        : (pointCount === 2 ? [routeTotals(properties)] : []);
    if (!Array.isArray(segments) || segments.length !== pointCount - 1) return [];
    return segments.map((segment) => {
        if (!Number.isFinite(segment?.distance) || !Number.isFinite(segment.duration)) return "";
        return `${formatDistance(segment.distance)} · ${formatRouteTime(profile, segment).value}`;
    });
}

function roundTripDuration(profile, { summary, ascent, descent } = {}) {
    const { timing } = profileInfo(profile);
    if (timing !== din33466Timing || !summary) return "";
    const { distance, duration } = summary;
    const outbound = timing.estimate({ distance, ascent, descent });
    if (outbound === null) {
        return Number.isFinite(duration) ? `Round trip: ${formatDuration(duration * 2)} est.` : "";
    }

    const inbound = timing.estimate({ distance, ascent: descent, descent: ascent });
    return `Round trip: ${formatDuration(outbound + inbound)}`;
}

function lineCoordinates(geometry) {
    if (geometry?.type === "LineString") return geometry.coordinates;
    if (geometry?.type === "MultiLineString") return geometry.coordinates.flat();
    return [];
}

function isPosition(position) {
    return Array.isArray(position)
        && Number.isFinite(position[0]) && Math.abs(position[0]) <= 180
        && Number.isFinite(position[1]) && Math.abs(position[1]) <= 90;
}

function isLine(positions) {
    return Array.isArray(positions) && positions.length >= 2 && positions.every(isPosition);
}

function hasValidGeometry({ geometry }) {
    if (geometry?.type === "LineString") return isLine(geometry.coordinates);
    return geometry?.type === "MultiLineString" && Array.isArray(geometry.coordinates)
        && geometry.coordinates.length > 0 && geometry.coordinates.every(isLine);
}

function isAmount(value) {
    return Number.isFinite(value) && value >= 0;
}

// Elevation and segments are optional; the views have fallbacks for them.
function isCompleteRoute(feature) {
    const totals = feature?.properties?.summary;
    return Boolean(totals) && isAmount(totals.distance) && isAmount(totals.duration) && hasValidGeometry(feature);
}

function routeBounds(feature) {
    const coordinates = lineCoordinates(feature?.geometry);
    if (!coordinates.length) return null;
    // A loop, not Math.min(...array): spreading very long routes overflows the call stack.
    let [west, south] = coordinates[0];
    let [east, north] = coordinates[0];
    for (const [longitude, latitude] of coordinates) {
        if (longitude < west) west = longitude;
        if (longitude > east) east = longitude;
        if (latitude < south) south = latitude;
        if (latitude > north) north = latitude;
    }
    return [[west, south], [east, north]];
}

function createPin(number, type) {
    const pin = document.createElement("div");
    pin.className = `route-pin route-pin-${type}`;
    pin.setAttribute("aria-label", `Route stop ${number}. Drag to move.`);
    const label = document.createElement("span");
    label.textContent = String(number);
    pin.append(label);
    return pin;
}

export function createRoutingController({ map, maplibregl, apiKey, panel, summary, beforeLayerId, isMenuOpen = () => false, onMenuClose, onMenuOpen, onSelectionStart, onStatus }) {
    let start = null;
    let destination = null;
    let stops = [];
    let markers = [];
    let route = emptyRoute();
    let requestController = null;
    let locationRequest = null;
    let failureToastTimer = null;
    let active = false;
    let selection = null;
    let draggedPointIndex = null;
    // "selection" or "offline" while that message is showing, otherwise null.
    let panelStatusKind = null;
    // Without sheet elements (e.g. other pages/tests) the sheet is a no-op.
    const sheet = summary
        ? createRouteSummarySheet({
            summary,
            onFit: fitRoute,
            onEdit: () => onMenuOpen?.(),
            onReverse: () => reverseRoute({ fromSummary: true }),
            onClear: clear
        })
        : { bottomInset: () => 0, destroy() {}, hide() {}, show() {} };

    function setPanelStatus(message, kind = null) {
        panel.status.textContent = message;
        panelStatusKind = kind;
    }

    function coordinates() {
        return start && destination ? [start, ...stops, destination] : [];
    }

    function routePoints() {
        return [start, ...stops, destination].filter(Boolean);
    }

    function setRoutePoints(points) {
        start = points[0] ?? null;
        destination = points.length > 1 ? points.at(-1) : null;
        stops = points.length > 2 ? points.slice(1, -1) : [];
    }

    function markerPoints() {
        const points = routePoints();
        return points.map((coordinate, index) => ({
            coordinate,
            type: index === 0 ? "start" : index === points.length - 1 ? "destination" : "stop",
            index
        }));
    }

    function syncFields() {
        panel.startField.textContent = start ? "Change start on map" : "Select start on map";
        panel.destinationField.textContent = destination ? "Change destination on map" : "Select destination on map";
        panel.reverseButton.hidden = !start || !destination;
        renderPointsList();
        panel.addStopButton.hidden = !start || !destination;
        panel.distance.hidden = !route.features.length;
        panel.duration.hidden = !route.features.length;
        const roundTrip = roundTripDuration(panel.profile.value, route.features[0]?.properties);
        panel.roundTrip.textContent = roundTrip;
        panel.roundTrip.hidden = !roundTrip;
    }

    function pointLabel(index, total) {
        if (index === 0) return "Start";
        if (index === total - 1) return "Destination";
        return `Stop ${index}`;
    }

    function reorderPoint(fromIndex, toIndex) {
        if (fromIndex === toIndex) return;
        const points = routePoints();
        const [point] = points.splice(fromIndex, 1);
        points.splice(toIndex, 0, point);
        setRoutePoints(points);
        refreshRoute();
    }

    async function reverseRoute({ fromSummary = false } = {}) {
        if (!active || !start || !destination) return;
        const restoreFocus = fromSummary && document.activeElement === summary.reverseButton;
        selection = null;
        setRoutePoints(coordinates().reverse());
        const recalculated = await refreshRoute({ fromSummary });
        if (recalculated && restoreFocus && document.activeElement === document.body) {
            summary.reverseButton.focus();
        }
    }

    function renderPointsList() {
        const points = routePoints();
        const legs = routeLegs(panel.profile.value, route.features[0]?.properties, points.length);
        const focusedButton = document.activeElement?.closest(".routing-delete-point");
        const focusedIndex = panel.pointsList.contains(focusedButton)
            ? Number(focusedButton.parentElement.dataset.pointIndex)
            : null;
        const clearDragState = () => {
            panel.pointsList.querySelectorAll(".is-dragging, .is-drop-target").forEach((element) => {
                element.classList.remove("is-dragging", "is-drop-target");
            });
        };
        panel.pointsList.replaceChildren(...points.map((_, index) => {
            const row = document.createElement("li");
            row.className = "routing-point-row";
            row.draggable = points.length > 1;
            const label = pointLabel(index, points.length);

            const handle = document.createElement("button");
            handle.className = "routing-drag-handle";
            handle.type = "button";
            handle.textContent = "☰";
            handle.setAttribute("aria-label", `Drag ${label} to reorder`);
            handle.hidden = !row.draggable;
            handle.draggable = true;

            const title = document.createElement("strong");
            title.className = "routing-point-label";
            title.textContent = `${index + 1} · ${label}`;

            const remove = document.createElement("button");
            remove.className = "routing-delete-point";
            remove.type = "button";
            remove.setAttribute("aria-label", `Remove ${label.toLowerCase()}`);
            remove.append(createTrashIcon());
            remove.addEventListener("click", () => {
                const updatedPoints = routePoints();
                updatedPoints.splice(index, 1);
                setRoutePoints(updatedPoints);
                selection = null;
                refreshRoute();
            });
            row.append(handle, title, remove);
            if (legs[index]) {
                const leg = document.createElement("span");
                leg.className = "route-leg";
                leg.textContent = legs[index];
                row.append(leg);
            }

            const markDragging = () => {
                draggedPointIndex = index;
                clearDragState();
                row.classList.add("is-dragging");
            };
            const startDrag = (event) => {
                markDragging();
                event.dataTransfer?.setData("text/plain", String(index));
            };
            row.addEventListener("dragstart", startDrag);
            handle.addEventListener("dragstart", startDrag);
            row.addEventListener("dragover", (event) => {
                event.preventDefault();
                if (draggedPointIndex !== index) {
                    clearDragState();
                    row.classList.add("is-drop-target");
                }
            });
            row.addEventListener("drop", (event) => {
                event.preventDefault();
                const fromIndex = Number(event.dataTransfer?.getData("text/plain") ?? draggedPointIndex);
                if (Number.isInteger(fromIndex)) reorderPoint(fromIndex, index);
                draggedPointIndex = null;
                clearDragState();
            });
            row.addEventListener("dragend", () => {
                draggedPointIndex = null;
                clearDragState();
            });
            handle.addEventListener("pointerdown", markDragging);
            handle.addEventListener("pointerup", (event) => {
                const targetRow = document.elementFromPoint(event.clientX, event.clientY)?.closest(".routing-point-row");
                const targetIndex = Number(targetRow?.dataset.pointIndex);
                if (Number.isInteger(draggedPointIndex) && Number.isInteger(targetIndex)) reorderPoint(draggedPointIndex, targetIndex);
                draggedPointIndex = null;
                clearDragState();
            });
            row.dataset.pointIndex = String(index);
            return row;
        }));
        panel.pointsList.hidden = points.length === 0;
        if (focusedIndex !== null) {
            const row = panel.pointsList.children[Math.min(focusedIndex, points.length - 1)];
            const nextButton = row?.querySelector(".routing-delete-point") ?? panel.startField;
            nextButton.focus({ preventScroll: true });
        }
    }

    function ensureOverlay() {
        if (!map.getSource(routeSourceId)) map.addSource(routeSourceId, { type: "geojson", data: route });
        // Keep the route below the location marker. Without that layer, add it on top.
        const beforeId = map.getLayer(beforeLayerId) ? beforeLayerId : undefined;
        if (!map.getLayer(routeOutlineLayerId)) {
            map.addLayer({ id: routeOutlineLayerId, type: "line", source: routeSourceId,
                paint: { "line-color": "#ffffff", "line-width": 10, "line-opacity": 0.96 } }, beforeId);
        }
        if (!map.getLayer(routeLineLayerId)) {
            map.addLayer({ id: routeLineLayerId, type: "line", source: routeSourceId,
                paint: { "line-color": "#dc3030", "line-width": 6, "line-opacity": 1 } }, beforeId);
        }
    }

    // MapLibre has no style to return until sources can be added. isStyleLoaded() is no
    // substitute: it also waits for tiles, so a route could go undrawn on a ready style.
    function isStyleReady() {
        return Boolean(map.getStyle());
    }

    // Before the style is ready nothing is drawn; ensureAfterStyleLoad draws the route then.
    function syncRoute() {
        if (route.features.length && isStyleReady()) ensureOverlay();
        map.getSource(routeSourceId)?.setData(route);
    }

    function syncMarkers() {
        markers.forEach((marker) => marker.remove());
        markers = markerPoints().map((point, index) => {
            const marker = new maplibregl.Marker({ element: createPin(index + 1, point.type), anchor: "bottom", draggable: true })
                .setLngLat(point.coordinate)
                .addTo(map);
            marker.on("dragend", () => {
                const moved = marker.getLngLat();
                const movedCoordinate = [moved.lng, moved.lat];
                const points = routePoints();
                points[point.index] = movedCoordinate;
                setRoutePoints(points);
                refreshRoute();
            });
            return marker;
        });
    }

    function summaryView(feature) {
        const properties = feature.properties ?? {};
        const profile = profileInfo(panel.profile.value);
        const points = markerPoints();
        const legs = routeLegs(panel.profile.value, properties, points.length);
        return {
            profileLabel: profile.label,
            icon: profile.icon,
            distance: formatDistance(properties.summary?.distance ?? 0),
            duration: formatRouteTime(panel.profile.value, routeTotals(properties)),
            roundTrip: roundTripDuration(panel.profile.value, properties),
            elevation: hasElevation(properties) ? `↑ ${Math.round(properties.ascent)} m / ↓ ${Math.round(properties.descent)} m` : null,
            points: points.map(({ type, index }) => ({ type, label: pointLabel(index, points.length), leg: legs[index] }))
        };
    }

    function showSummary(options) {
        const feature = route.features[0];
        if (feature) sheet.show(summaryView(feature), options);
    }

    function fitRoute() {
        const bounds = routeBounds(route.features[0]);
        if (!bounds) return;
        map.fitBounds(bounds, {
            padding: { top: fitMarginPx, right: fitMarginPx, left: fitMarginPx, bottom: sheet.bottomInset() + fitMarginPx }
        });
    }

    function invalidatePendingWork() {
        requestController?.abort();
        requestController = null;
        locationRequest = null;
        window.clearTimeout(failureToastTimer);
    }

    function removeRoute() {
        sheet.hide();
        route = emptyRoute();
        syncRoute();
        syncFields();
    }

    function resetRoute() {
        invalidatePendingWork();
        setPanelStatus("");
        removeRoute();
    }

    function reportFailure(message, { fromSummary, statusKind }) {
        setPanelStatus(message, statusKind);
        if (fromSummary) {
            onStatus(message);
            return;
        }
        // Wait for the current tap to finish: it may still be closing the menu.
        failureToastTimer = window.setTimeout(() => {
            if (!isMenuOpen()) onStatus(message);
        });
    }

    async function requestRoute({ fromSummary = false } = {}) {
        resetRoute();
        if (!active || !start || !destination || !apiKey) return;
        if (!navigator.onLine) {
            reportFailure(offlineMessage, { fromSummary, statusKind: "offline" });
            return;
        }
        const controller = new AbortController();
        const points = coordinates().map((point) => [...point]);
        const profile = panel.profile.value;
        requestController = controller;
        const isCurrent = () => active && requestController === controller;
        setPanelStatus(fromSummary ? "Reversing route…" : "Finding route…");
        if (fromSummary) onStatus("Reversing route…");
        try {
            const response = await fetch(`https://api.heigit.org/openrouteservice/v2/directions/${profile}/geojson`, {
                method: "POST",
                headers: { Authorization: apiKey, "Content-Type": "application/json" },
                body: JSON.stringify({ coordinates: points, elevation: true }),
                signal: controller.signal
            });
            if (!isCurrent()) return;
            if (!response.ok) throw new Error("route request failed");
            const feature = (await response.json()).features?.[0];
            if (!isCurrent()) return;
            if (!isCompleteRoute(feature)) throw new Error("route unavailable");
            route = { type: "FeatureCollection", features: [feature] };
            syncRoute();
            panel.distance.textContent = `Distance: ${formatDistance(feature.properties.summary.distance)}`;
            renderRouteDuration(panel.duration, formatRouteTime(profile, routeTotals(feature.properties)), "Time");
            setPanelStatus("");
            syncFields();
            showSummary({ collapsed: true });
            // Only a freshly calculated route fits; style-reload re-renders go through syncRoute().
            fitRoute();
            if (fromSummary) onStatus("Route reversed.");
            return true;
        } catch (error) {
            if (isCurrent() && error.name !== "AbortError") {
                removeRoute();
                reportFailure("Could not calculate a route. Please try again.", { fromSummary });
            }
        } finally {
            if (isCurrent()) requestController = null;
        }
    }

    function refreshRoute(options) {
        syncMarkers();
        return requestRoute(options);
    }

    function beginSelection(type) {
        if (type === "destination" && !start) {
            setPanelStatus("Select a start location first.");
            return;
        }
        onSelectionStart?.();
        selection = type;
        setPanelStatus(selectionPrompt, "selection");
        onMenuClose?.();
    }

    // Another map selection took over: drop the pick, keep the points and route already set.
    function cancelSelection() {
        if (!selection) return;
        selection = null;
        if (panelStatusKind === "selection") setPanelStatus("");
    }

    function onMapClick(event) {
        if (!active || !selection) return;
        event.preventDefault?.();
        const coordinate = [event.lngLat.lng, event.lngLat.lat];
        const selectedType = selection;
        if (selectedType === "start") start = coordinate;
        else if (selectedType === "destination") destination = coordinate;
        else stops.push(coordinate);
        selection = null;
        refreshRoute();
        // Once a route exists, leave the map visible after placing extra stops.
        // The start-location flow still returns to Routing so the user can choose
        // their destination.
        if (selectedType === "start") onMenuOpen?.();
    }

    // Shortcut for on-map selection (e.g. "Route from here" in the nearby panel).
    function setPoint(type, coordinate) {
        if (type === "destination" && !start) return;
        if (!active) open();
        selection = null;
        if (type === "start") start = coordinate;
        else destination = coordinate;
        refreshRoute();
        if (!destination) {
            setPanelStatus("Now select a destination.");
            onMenuOpen?.();
        }
    }

    function open() {
        active = true;
        panel.root.hidden = false;
        syncRoute();
        syncFields();
        showSummary();
        if (!navigator.onLine) {
            // Reopening after an offline failure: the message was already shown.
            if (panelStatusKind === "offline") return;
            setPanelStatus(offlineMessage, "offline");
            onStatus(offlineMessage);
        } else if (!apiKey) {
            setPanelStatus("Routing preview is ready. Add an API key to calculate routes.");
            onStatus("Routing is not configured for this deployment.");
        }
    }

    function clear() {
        start = null;
        destination = null;
        stops = [];
        selection = null;
        markers.forEach((marker) => marker.remove());
        markers = [];
        resetRoute();
    }

    function close() {
        active = false;
        clear();
        panel.root.hidden = true;
    }

    function useCurrentLocation() {
        if (!active) return;
        locationRequest = null;
        if (!("geolocation" in navigator)) {
            setPanelStatus("This browser does not support location access.");
            return;
        }
        const request = {};
        locationRequest = request;
        const isCurrent = () => active && locationRequest === request;
        setPanelStatus("Requesting your current location…");
        navigator.geolocation.getCurrentPosition(
            (position) => {
                if (!isCurrent()) return;
                start = [position.coords.longitude, position.coords.latitude];
                refreshRoute();
                if (!destination) setPanelStatus("Now select a destination.");
            },
            () => {
                if (!isCurrent()) return;
                locationRequest = null;
                setPanelStatus("Location access was denied or unavailable.");
            },
            { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 }
        );
    }

    map.on("click", onMapClick);
    panel.profile.addEventListener("change", () => requestRoute());
    panel.startField.addEventListener("click", () => beginSelection("start"));
    panel.destinationField.addEventListener("click", () => beginSelection("destination"));
    panel.reverseButton.addEventListener("click", () => reverseRoute());
    panel.addStopButton.addEventListener("click", () => beginSelection("stop"));
    panel.currentLocationButton.addEventListener("click", useCurrentLocation);
    panel.clearButton.addEventListener("click", clear);
    panel.closeButton.addEventListener("click", close);
    return {
        cancelSelection, clear, close, ensureAfterStyleLoad: syncRoute, open, setPoint,
        get hasStart() { return start !== null; },
        get isSelecting() { return active && selection !== null; }
    };
}
