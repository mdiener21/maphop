import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRoutingController } from "../../src/js/map/routing-controller.js";

function makePanel() {
    document.body.innerHTML = `<section hidden><button></button><button></button><button></button><button></button><select><option value="foot-hiking">Hiking</option><option value="cycling-mountain">Mountain bike</option><option value="foot-walking">Walking</option></select><button></button><button></button><button hidden></button><div></div><p hidden></p><p hidden></p><p hidden></p><p></p></section>`;
    const [closeButton, currentLocationButton, clearButton, addStopButton, startField, destinationField, reverseButton] = document.querySelectorAll("button");
    const [distance, duration, roundTrip, status] = document.querySelectorAll("p");
    return { root: document.querySelector("section"), closeButton, currentLocationButton, clearButton, addStopButton, profile: document.querySelector("select"), startField, destinationField, reverseButton, pointsList: document.querySelector("div"), distance, duration, roundTrip, status };
}

function makeSummary() {
    const app = document.createElement("div");
    app.innerHTML = `<section hidden>
        <button type="button" class="toggle" aria-expanded="false"></button>
        <div class="header"><span class="profile"></span><strong></strong><span class="duration"></span><button type="button" class="reverse">Reverse route</button><button type="button" class="close">×</button></div>
        <p hidden></p><p class="round-trip" hidden></p>
        <ol></ol>
        <div><button type="button" class="fit">Fit route</button><button type="button" class="edit">Edit</button><button type="button" class="clear">Clear</button></div>
    </section>`;
    document.body.append(app);
    const root = app.querySelector("section");
    Object.defineProperty(root, "offsetHeight", { configurable: true, get: () => 120 });
    const find = (selector) => root.querySelector(selector);
    return {
        root, profile: find(".profile"), distance: find("strong"), duration: find(".duration"), elevation: find("p"), roundTrip: find(".round-trip"),
        closeButton: find(".close"), toggle: find(".toggle"), header: find(".header"), points: find("ol"),
        fitButton: find(".fit"), editButton: find(".edit"), reverseButton: find(".reverse"), clearButton: find(".clear")
    };
}

function stubDesktop(matches) {
    window.matchMedia = vi.fn((query) => ({ matches: matches && query === "(min-width: 700px)", media: query }));
}

function pointer(type, clientY) {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { clientX: 0, clientY, pointerId: 1 });
    return event;
}

function swipe(element, deltaY) {
    element.dispatchEvent(pointer("pointerdown", 200));
    element.dispatchEvent(pointer("pointerup", 200 + deltaY));
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function routeResponse(distance, duration, elevation = {}) {
    return { ok: true, json: async () => ({ features: [{ geometry: { type: "LineString", coordinates: [[1, 2, 500], [3, 4, 620]] }, properties: { summary: { distance, duration }, ...elevation } }] }) };
}

function selectStartAndDestination(panel, map) {
    panel.startField.click();
    map.handlers.click({ lngLat: { lng: 1, lat: 2 } });
    panel.destinationField.click();
    map.handlers.click({ lngLat: { lng: 3, lat: 4 } });
}

function makeMap() {
    const handlers = {};
    const source = { setData: vi.fn() };
    const sources = new Map();
    return {
        on: vi.fn((name, handler) => { handlers[name] = handler; }),
        getSource: vi.fn((id) => sources.get(id)),
        getLayer: vi.fn(() => null),
        addSource: vi.fn((id, definition) => { sources.set(id, { ...source, definition }); }),
        addLayer: vi.fn(),
        getStyle: () => ({}),
        fitBounds: vi.fn(),
        handlers,
        source
    };
}

function makeStyleResetMap() {
    const handlers = {};
    const sources = new Map();
    const layers = new Map();
    return {
        on: vi.fn((name, handler) => { handlers[name] = handler; }),
        getSource: vi.fn((id) => sources.get(id)),
        getLayer: vi.fn((id) => layers.get(id)),
        addSource: vi.fn((id, definition) => {
            sources.set(id, { definition, setData: vi.fn() });
        }),
        getStyle: () => ({}),
        addLayer: vi.fn((definition) => { layers.set(definition.id, definition); }),
        fitBounds: vi.fn(),
        handlers,
        resetStyle: () => { sources.clear(); layers.clear(); },
        source: (id) => sources.get(id)
    };
}

function makeMaplibreMocks() {
    const marker = { setLngLat: vi.fn().mockReturnThis(), addTo: vi.fn().mockReturnThis(), on: vi.fn(), remove: vi.fn() };
    return { marker, maplibregl: { Marker: vi.fn(function Marker() { return marker; }) } };
}


function deferred() {
    let resolve, reject;
    const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
    return { promise, resolve, reject };
}

function routeBody(distance = 1200) {
    return { features: [{ geometry: { type: "LineString", coordinates: [[1, 2], [3, 4]] }, properties: { summary: { distance, duration: 540 } } }] };
}

function startRouting({ map = makeStyleResetMap(), beforeLayerId, onStatus = vi.fn(), isMenuOpen, onMenuOpen } = {}) {
    const panel = makePanel();
    const { marker, maplibregl } = makeMaplibreMocks();
    const summary = makeSummary();
    const controller = createRoutingController({ map, maplibregl, panel, summary, beforeLayerId, apiKey: "test", onStatus, isMenuOpen, onMenuOpen });
    controller.open();
    panel.startField.click();
    map.handlers.click({ lngLat: { lng: 1, lat: 2 } });
    panel.destinationField.click();
    map.handlers.click({ lngLat: { lng: 3, lat: 4 } });
    return { map, panel, controller, summary, marker, maplibregl, onStatus };
}

const routeFailure = "Could not calculate a route. Please try again.";
const routeOffline = "Routing needs an internet connection.";

function toasts(onStatus, message) {
    return onStatus.mock.calls.filter(([text]) => text === message).length;
}

// Let all continuations of controlled request/location completions finish.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("routing controller", () => {
    beforeEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete window.matchMedia; });

    it("reverses all points from the summary or editor and ignores the superseded result", async () => {
        const reversed = deferred();
        const request = vi.fn().mockResolvedValue(routeResponse(1200, 540));
        vi.stubGlobal("fetch", request);
        const { map, panel, summary } = startRouting();
        for (const [lng, lat] of [[5, 6], [7, 8]]) {
            panel.addStopButton.click();
            map.handlers.click({ lngLat: { lng, lat } });
        }
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));

        request.mockImplementationOnce(() => reversed.promise);
        summary.reverseButton.click();
        const options = request.mock.calls.at(-1)[1];
        expect(JSON.parse(options.body).coordinates).toEqual([[3, 4], [7, 8], [5, 6], [1, 2]]);
        expect(summary.root.hidden).toBe(true);
        expect(panel.reverseButton.hidden).toBe(false);

        panel.reverseButton.click();
        expect(options.signal.aborted).toBe(true);
        expect(JSON.parse(request.mock.calls.at(-1)[1].body).coordinates).toEqual([[1, 2], [5, 6], [7, 8], [3, 4]]);
        reversed.resolve(routeResponse(3100, 900));
        await settle();
        expect(summary.distance.textContent).toBe("1.2 km");

        panel.clearButton.click();
        expect(panel.reverseButton.hidden).toBe(true);
    });

    it("adds a faster downhill return to the outbound hiking time", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(routeResponse(8000, 3600, { ascent: 900, descent: 0 })));
        const { panel, summary } = startRouting();

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(panel.duration.textContent).toBe("Hiking time (DIN 33466): 4 h 0 min");
        expect(panel.roundTrip.textContent).toBe("Round trip: 6 h 54 min");
        expect(summary.roundTrip.textContent).toBe(panel.roundTrip.textContent);
        expect(panel.roundTrip.hidden).toBe(false);
        expect(summary.roundTrip.hidden).toBe(false);

        panel.profile.value = "cycling-mountain";
        panel.profile.dispatchEvent(new Event("change"));
        expect(panel.roundTrip.hidden).toBe(true);
        await vi.waitFor(() => expect(summary.profile.textContent).toBe("Mountain bike"));
        expect(panel.roundTrip.hidden).toBe(true);
        expect(summary.roundTrip.hidden).toBe(true);
    });

    it("shows each routed leg in order in the editor and summary", async () => {
        const threePoints = deferred();
        vi.stubGlobal("fetch", vi.fn()
            .mockResolvedValueOnce(routeResponse(1200, 540, { segments: [] }))
            .mockImplementationOnce(() => threePoints.promise));
        const { map, panel, summary } = startRouting();
        const legDetails = (list) => [...list.querySelectorAll(".route-leg")].map((leg) => leg.textContent);

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(legDetails(panel.pointsList)).toEqual(["1.2 km · 9 min est."]);
        expect(panel.roundTrip.textContent).toBe("Round trip: 18 min est.");

        panel.addStopButton.click();
        map.handlers.click({ lngLat: { lng: 5, lat: 6 } });
        expect(legDetails(panel.pointsList)).toEqual([]);
        expect(panel.roundTrip.hidden).toBe(true);
        threePoints.resolve(routeResponse(4500, 3000, {
            ascent: 300, descent: 0,
            segments: [
                { distance: 4000, duration: 2760, ascent: 300, descent: 0 },
                { distance: 500, duration: 240 }
            ]
        }));

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(legDetails(panel.pointsList)).toEqual(["4.0 km · 1 h 30 min", "500 m · 4 min est."]);
        expect(legDetails(summary.points)).toEqual(legDetails(panel.pointsList));
        expect(panel.pointsList.textContent).toMatch(/Start.*1 h 30 min.*Stop 1.*4 min est\..*Destination/);
        expect(summary.points.textContent).toMatch(/Start.*1 h 30 min.*Stop 1.*4 min est\..*Destination/);
    });

    it("removes endpoints and keeps the remaining points in route order", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(routeResponse(1200, 540)));
        const { map, panel, summary } = startRouting();
        const button = (point) => panel.pointsList.querySelector(`button[aria-label="Remove ${point}"]`);
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        panel.addStopButton.click();
        map.handlers.click({ lngLat: { lng: 5, lat: 6 } });
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));

        expect(button("start")).toBeTruthy();
        button("start").focus();
        button("start").click();
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).coordinates).toEqual([[5, 6], [3, 4]]);
        expect(document.activeElement).toBe(button("start"));

        button("destination").focus();
        button("destination").click();
        expect(summary.root.hidden).toBe(true);
        expect(panel.pointsList.hidden).toBe(false);
        expect(panel.duration.hidden).toBe(true);
        expect(document.activeElement).toBe(button("start"));

        button("start").click();
        expect(panel.pointsList.hidden).toBe(true);
        expect(document.activeElement).toBe(panel.startField);
        expect(fetch).toHaveBeenCalledTimes(3);
    });

    it("opens for endpoint selection without a configured key", () => {
        const onStatus = vi.fn();
        const panel = makePanel();
        const controller = createRoutingController({ map: makeMap(), maplibregl: {}, apiKey: "", panel, onStatus });
        controller.open();
        expect(panel.root.hidden).toBe(false);
        expect(onStatus).toHaveBeenCalledWith("Routing is not configured for this deployment.");
    });

    it("sets start then destination from map clicks and requests the selected profile", async () => {
        const map = makeMap();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [{ geometry: { type: "LineString", coordinates: [[1, 2], [3, 4]] }, properties: { summary: { distance: 1200, duration: 540 } } }] }) });
        const panel = makePanel();
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, onStatus: vi.fn() });
        controller.open();
        panel.startField.click();
        map.handlers.click({ lngLat: { lng: 1, lat: 2 } });
        panel.destinationField.click();
        map.handlers.click({ lngLat: { lng: 3, lat: 4 } });
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
        expect(fetch.mock.calls[0][0]).toBe("https://api.heigit.org/openrouteservice/v2/directions/foot-hiking/geojson");
        await vi.waitFor(() => expect(map.addSource).toHaveBeenCalledWith("walking-route", expect.objectContaining({
            data: expect.objectContaining({ features: [expect.any(Object)] })
        })));
        expect(map.source.setData).toHaveBeenCalled();

        panel.profile.value = "cycling-mountain";
        panel.profile.dispatchEvent(new Event("change"));
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
        expect(fetch.mock.calls[1][0]).toBe("https://api.heigit.org/openrouteservice/v2/directions/cycling-mountain/geojson");
    });

    describe("setPoint shortcut", () => {
        function setup() {
            const map = makeMap();
            const { maplibregl } = makeMaplibreMocks();
            global.fetch = vi.fn().mockResolvedValue(routeResponse(1200, 540));
            const panel = makePanel();
            const onMenuOpen = vi.fn();
            const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, onMenuOpen, onStatus: vi.fn() });
            return { map, panel, controller, onMenuOpen };
        }

        it("opens routing with the start set and asks for a destination", () => {
            const { panel, controller, onMenuOpen } = setup();
            expect(controller.hasStart).toBe(false);
            controller.setPoint("start", [1, 2]);
            expect(panel.root.hidden).toBe(false);
            expect(controller.hasStart).toBe(true);
            expect(panel.startField.textContent).toBe("Change start on map");
            expect(panel.status.textContent).toBe("Now select a destination.");
            expect(onMenuOpen).toHaveBeenCalledOnce();
            expect(fetch).not.toHaveBeenCalled();
        });

        it("ignores a destination before a start exists", () => {
            const { panel, controller } = setup();
            controller.setPoint("destination", [3, 4]);
            expect(panel.root.hidden).toBe(true);
            expect(controller.hasStart).toBe(false);
            expect(fetch).not.toHaveBeenCalled();
        });

        it("sets or replaces the destination, keeps stops and recalculates", async () => {
            const { map, panel, controller, onMenuOpen } = setup();
            controller.open();
            selectStartAndDestination(panel, map);
            panel.addStopButton.click();
            map.handlers.click({ lngLat: { lng: 5, lat: 6 } });
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));

            controller.setPoint("destination", [7, 8]);
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
            expect(JSON.parse(fetch.mock.calls[2][1].body).coordinates).toEqual([[1, 2], [5, 6], [7, 8]]);
            expect(onMenuOpen).toHaveBeenCalledOnce();
        });

        it("replaces the start of an existing route and recalculates", async () => {
            const { map, panel, controller } = setup();
            controller.open();
            selectStartAndDestination(panel, map);
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());

            controller.setPoint("start", [9, 10]);
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
            expect(JSON.parse(fetch.mock.calls[1][1].body).coordinates).toEqual([[9, 10], [3, 4]]);
            expect(panel.status.textContent).not.toBe("Now select a destination.");
        });
    });

    it("restores the route overlay when the map style resets while a route request is pending", async () => {
        const map = makeStyleResetMap();
        const panel = makePanel();
        const { maplibregl } = makeMaplibreMocks();
        let resolveRoute;
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: () => new Promise((resolve) => { resolveRoute = resolve; })
        });
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, onStatus: vi.fn() });

        controller.open();
        panel.startField.click();
        map.handlers.click({ lngLat: { lng: 1, lat: 2 } });
        panel.destinationField.click();
        map.handlers.click({ lngLat: { lng: 3, lat: 4 } });
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());

        map.resetStyle();
        resolveRoute({ features: [{ geometry: { type: "LineString", coordinates: [[1, 2], [3, 4]] }, properties: { summary: { distance: 1200, duration: 540 } } }] });

        await vi.waitFor(() => expect(map.source("walking-route").setData).toHaveBeenCalled());
        expect(map.source("walking-route").definition.data.features).toHaveLength(1);
        expect(map.addLayer).toHaveBeenCalledTimes(2);
    });

    it.each([[true, "location-bottom"], [false, undefined]])(
        "draws the route below the location marker when its layers exist: %s",
        async (locationLayersExist, expectedBeforeId) => {
            vi.stubGlobal("fetch", vi.fn().mockResolvedValue(routeResponse(1200, 540)));
            const map = makeStyleResetMap();
            if (locationLayersExist) map.addLayer({ id: "location-bottom" });
            map.addLayer.mockClear();
            startRouting({ map, beforeLayerId: "location-bottom" });

            await vi.waitFor(() => expect(map.addLayer).toHaveBeenCalledTimes(2));
            expect(map.addLayer.mock.calls.map(([layer, beforeId]) => [layer.id, beforeId])).toEqual([
                ["walking-route-outline", expectedBeforeId],
                ["walking-route-line", expectedBeforeId]
            ]);
        }
    );

    it("collapses the menu for selection, reopens it, and adds stops in route order", async () => {
        const map = makeMap();
        const panel = makePanel();
        const { maplibregl } = makeMaplibreMocks();
        const onMenuClose = vi.fn();
        const onMenuOpen = vi.fn();
        global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [{ geometry: { type: "LineString", coordinates: [] }, properties: { summary: { distance: 100, duration: 60 } } }] }) });
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, onMenuClose, onMenuOpen, onStatus: vi.fn() });

        controller.open();
        panel.startField.click();
        expect(onMenuClose).toHaveBeenCalledOnce();
        map.handlers.click({ lngLat: { lng: 1, lat: 2 } });
        expect(onMenuOpen).toHaveBeenCalledOnce();
        panel.destinationField.click();
        map.handlers.click({ lngLat: { lng: 3, lat: 4 } });
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
        expect(onMenuOpen).toHaveBeenCalledOnce();
        panel.addStopButton.click();
        map.handlers.click({ lngLat: { lng: 5, lat: 6 } });
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
        expect(onMenuOpen).toHaveBeenCalledOnce();

        expect(JSON.parse(fetch.mock.calls[1][1].body).coordinates).toEqual([[1, 2], [5, 6], [3, 4]]);
        expect(panel.pointsList.textContent).toContain("2 · Stop 1");
        expect(panel.pointsList.textContent).not.toContain("6.00000");

        const transfer = {
            value: "",
            setData(_type, value) { this.value = value; },
            getData() { return this.value; }
        };
        const dragStart = new Event("dragstart", { bubbles: true });
        Object.defineProperty(dragStart, "dataTransfer", { value: transfer });
        panel.pointsList.querySelectorAll(".routing-point-row")[1].dispatchEvent(dragStart);
        const drop = new Event("drop", { bubbles: true });
        Object.defineProperty(drop, "dataTransfer", { value: transfer });
        panel.pointsList.querySelectorAll(".routing-point-row")[2].dispatchEvent(drop);
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
        expect(JSON.parse(fetch.mock.calls[2][1].body).coordinates).toEqual([[1, 2], [3, 4], [5, 6]]);

        panel.pointsList.querySelector('[aria-label="Remove stop 1"]').click();
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
        expect(JSON.parse(fetch.mock.calls[3][1].body).coordinates).toEqual([[1, 2], [5, 6]]);
    });

    it("shows the route summary sheet with route type, distance and estimated time after a successful route", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockResolvedValue(routeResponse(1200, 540));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });

        controller.open();
        expect(summary.root.hidden).toBe(true);
        selectStartAndDestination(panel, map);

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.profile.textContent).toBe("Hiking");
        expect(summary.distance.textContent).toBe("1.2 km");
        expect(summary.duration.textContent).toBe("9 min est.");
        expect(panel.distance.textContent).toBe("Distance: 1.2 km");
        expect(panel.duration.textContent).toBe("Time: 9 min est.");
        expect(summary.duration.querySelector("a")).toBeNull();
        expect(panel.duration.querySelector("a")).toBeNull();
        expect(panel.distance.hidden).toBe(false);
    });

    it("requests elevation from ORS and draws the route with 3D coordinates", async () => {
        const map = makeMap();
        const panel = makePanel();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockResolvedValue(routeResponse(1200, 540, { ascent: 120, descent: 0 }));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary: makeSummary(), onStatus: vi.fn() });

        controller.open();
        selectStartAndDestination(panel, map);

        await vi.waitFor(() => expect(map.addSource).toHaveBeenCalled());
        expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ coordinates: [[1, 2], [3, 4]], elevation: true });
        const drawn = map.addSource.mock.calls.at(-1)[1].data.features[0];
        expect(drawn.geometry.coordinates).toEqual([[1, 2, 500], [3, 4, 620]]);
    });

    it("shows the DIN 33466 hiking time and whole-metre ascent/descent for foot profiles", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        // 8 km, 900 m up → DIN 33466 = 4 h; ORS would say 2 h.
        global.fetch = vi.fn().mockResolvedValue(routeResponse(8000, 7200, { ascent: 900.4, descent: 12.6 }));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });

        controller.open();
        selectStartAndDestination(panel, map);

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.duration.textContent).toBe("Hiking time (DIN 33466): 4 h 2 min");
        expect(panel.duration.textContent).toBe("Hiking time (DIN 33466): 4 h 2 min");
        for (const duration of [summary.duration, panel.duration]) {
            const link = duration.querySelector('a[aria-haspopup="dialog"]');
            expect(link?.textContent).toBe("DIN 33466");
            expect(link?.getAttribute("href")).toBe("#hikingTimeGuide");
        }
        expect(summary.root.dataset.profileIcon).toBe("foot");
        expect(summary.elevation.hidden).toBe(false);
        expect(summary.elevation.textContent).toBe("↑ 900 m / ↓ 13 m");

        panel.profile.value = "foot-walking";
        panel.profile.dispatchEvent(new Event("change"));
        await vi.waitFor(() => expect(summary.profile.textContent).toBe("Walking"));
        expect(summary.duration.textContent).toBe("Hiking time (DIN 33466): 4 h 2 min");
    });

    it("shows the slope-aware riding time for mountain-bike routes, with ascent/descent", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        // 8 km / 18 km/h + 900 m / 750 m/h = 1 h 39 min; ORS would say 1 h. Descent adds nothing.
        global.fetch = vi.fn().mockResolvedValue(routeResponse(8000, 3600, { ascent: 900, descent: 900 }));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });
        panel.profile.value = "cycling-mountain";

        controller.open();
        selectStartAndDestination(panel, map);

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.duration.textContent).toBe("Riding time (est.): 1 h 39 min");
        expect(panel.duration.textContent).toBe("Riding time (est.): 1 h 39 min");
        expect(summary.duration.querySelector("a")).toBeNull();
        expect(panel.duration.querySelector("a")).toBeNull();
        expect(summary.duration.textContent).not.toContain("1 h 0 min");
        expect(summary.root.dataset.profileIcon).toBe("bike");
        expect(summary.elevation.textContent).toBe("↑ 900 m / ↓ 900 m");
    });

    it("shows the same riding time for mountain-bike routes that differ only in descent", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn()
            .mockResolvedValueOnce(routeResponse(8000, 3600, { ascent: 900, descent: 0 }))
            .mockResolvedValueOnce(routeResponse(8000, 3600, { ascent: 900, descent: 1500 }));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });
        panel.profile.value = "cycling-mountain";

        controller.open();
        selectStartAndDestination(panel, map);
        await vi.waitFor(() => expect(summary.elevation.textContent).toBe("↑ 900 m / ↓ 0 m"));
        const withoutDescent = summary.duration.textContent;

        panel.profile.dispatchEvent(new Event("change"));
        await vi.waitFor(() => expect(summary.elevation.textContent).toBe("↑ 900 m / ↓ 1500 m"));
        expect(withoutDescent).toBe("Riding time (est.): 1 h 39 min");
        expect(summary.duration.textContent).toBe(withoutDescent);
    });

    it("shows the riding time and hides the ascent/descent row for mountain-bike routes with an ascent but no descent", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockResolvedValue(routeResponse(8000, 3600, { ascent: 900 }));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });
        panel.profile.value = "cycling-mountain";

        controller.open();
        selectStartAndDestination(panel, map);

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.duration.textContent).toBe("Riding time (est.): 1 h 39 min");
        expect(panel.duration.textContent).toBe("Riding time (est.): 1 h 39 min");
        expect(summary.elevation.hidden).toBe(true);
    });

    it("falls back to the ORS time labelled est. for mountain-bike routes without an ascent", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockResolvedValue(routeResponse(8000, 3600));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });
        panel.profile.value = "cycling-mountain";

        controller.open();
        selectStartAndDestination(panel, map);

        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.duration.textContent).toBe("1 h 0 min est.");
        expect(panel.duration.textContent).toBe("Time: 1 h 0 min est.");
        expect(summary.elevation.hidden).toBe(true);
    });

    it("falls back to the ORS time and hides the ascent/descent row when elevation is missing", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn()
            .mockResolvedValueOnce(routeResponse(8000, 7200, { ascent: 900, descent: 0 }))
            .mockResolvedValueOnce(routeResponse(8000, 7200, { ascent: 900 }));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });

        controller.open();
        selectStartAndDestination(panel, map);
        await vi.waitFor(() => expect(summary.elevation.hidden).toBe(false));

        panel.profile.value = "foot-walking";
        panel.profile.dispatchEvent(new Event("change"));
        await vi.waitFor(() => expect(summary.duration.textContent).toBe("2 h 0 min est."));
        expect(summary.elevation.hidden).toBe(true);
    });

    it("hides the sheet while a recalculation is in flight, updates it on success and hides it on failure", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        let resolveSecond;
        global.fetch = vi.fn()
            .mockResolvedValueOnce(routeResponse(1200, 540))
            .mockReturnValueOnce(new Promise((resolve) => { resolveSecond = resolve; }))
            .mockResolvedValueOnce({ ok: false, json: async () => ({}) });
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });

        controller.open();
        selectStartAndDestination(panel, map);
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));

        panel.profile.value = "cycling-mountain";
        panel.profile.dispatchEvent(new Event("change"));
        expect(summary.root.hidden).toBe(true);
        resolveSecond(routeResponse(5000, 3600));
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.profile.textContent).toBe("Mountain bike");
        expect(summary.distance.textContent).toBe("5.0 km");
        expect(summary.duration.textContent).toBe("1 h 0 min est.");

        panel.profile.value = "foot-walking";
        panel.profile.dispatchEvent(new Event("change"));
        await vi.waitFor(() => expect(panel.status.textContent).toBe("Could not calculate a route. Please try again."));
        expect(summary.root.hidden).toBe(true);
    });

    it("dismisses the sheet with × but keeps the route, and shows it again on reopen or the next route", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockImplementation(async () => routeResponse(1200, 540));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });

        controller.open();
        selectStartAndDestination(panel, map);
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        const setDataCalls = map.source.setData.mock.calls.length;

        summary.closeButton.click();
        expect(summary.root.hidden).toBe(true);
        expect(map.source.setData).toHaveBeenCalledTimes(setDataCalls);
        expect(panel.distance.hidden).toBe(false);

        controller.open();
        expect(summary.root.hidden).toBe(false);

        summary.closeButton.click();
        panel.profile.value = "foot-walking";
        panel.profile.dispatchEvent(new Event("change"));
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        expect(summary.profile.textContent).toBe("Walking");
    });

    it("hides the sheet on Clear and when the Routing panel is closed", async () => {
        const map = makeMap();
        const panel = makePanel();
        const summary = makeSummary();
        const { maplibregl } = makeMaplibreMocks();
        global.fetch = vi.fn().mockImplementation(async () => routeResponse(1200, 540));
        const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });

        controller.open();
        selectStartAndDestination(panel, map);
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        panel.clearButton.click();
        expect(summary.root.hidden).toBe(true);
        controller.open();
        expect(summary.root.hidden).toBe(true);

        selectStartAndDestination(panel, map);
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        panel.closeButton.click();
        expect(summary.root.hidden).toBe(true);
    });

    describe("expandable sheet", () => {
        async function showRoute() {
            const map = makeMap();
            const panel = makePanel();
            const summary = makeSummary();
            const { maplibregl } = makeMaplibreMocks();
            global.fetch = vi.fn().mockImplementation(async () => routeResponse(1200, 540));
            const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onStatus: vi.fn() });
            controller.open();
            selectStartAndDestination(panel, map);
            await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
            return { map, panel, summary, controller };
        }

        const expanded = (summary) => summary.toggle.getAttribute("aria-expanded");

        it("toggles aria-expanded when the handle or the header row is tapped", async () => {
            const { summary } = await showRoute();
            expect(expanded(summary)).toBe("false");
            expect(summary.root.classList.contains("is-expanded")).toBe(false);

            summary.toggle.click();
            expect(expanded(summary)).toBe("true");
            expect(summary.root.classList.contains("is-expanded")).toBe(true);

            summary.header.click();
            expect(expanded(summary)).toBe("false");
            expect(summary.root.classList.contains("is-expanded")).toBe(false);
        });

        it("ignores header taps and swipes on desktop, where the card is always expanded", async () => {
            stubDesktop(true);
            const { summary } = await showRoute();

            summary.header.click();
            summary.toggle.click();
            swipe(summary.header, -60);

            expect(expanded(summary)).toBe("false");
            expect(summary.root.classList.contains("is-expanded")).toBe(false);
        });

        it("expands on a swipe up and collapses on a swipe down past the 30px threshold", async () => {
            const { summary } = await showRoute();

            swipe(summary.header, -10);
            expect(expanded(summary)).toBe("true"); // short movement is still a tap

            swipe(summary.header, -45);
            expect(expanded(summary)).toBe("true"); // swipe up keeps it expanded, no tap toggle

            swipe(summary.toggle, 45);
            expect(expanded(summary)).toBe("false");

            swipe(summary.toggle, 45);
            expect(expanded(summary)).toBe("false");

            swipe(summary.header, -60);
            expect(expanded(summary)).toBe("true");
        });

        it("does not toggle when × is pressed, and resets to collapsed for each new route", async () => {
            const { summary, panel } = await showRoute();
            summary.toggle.click();
            expect(expanded(summary)).toBe("true");

            panel.profile.value = "foot-walking";
            panel.profile.dispatchEvent(new Event("change"));
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
            await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
            expect(expanded(summary)).toBe("false");

            summary.closeButton.click();
            expect(expanded(summary)).toBe("false");
            expect(summary.root.hidden).toBe(true);
        });

        it("lists the ordered route points colour-coded like the pins and updates after a reorder or removed stop", async () => {
            const { summary, panel, map } = await showRoute();
            const listed = () => [...summary.points.children].map((item) => [
                item.dataset.pointType, item.querySelector(".route-summary-point-label").textContent
            ]);
            expect(listed()).toEqual([
                ["start", "Start"],
                ["destination", "Destination"]
            ]);
            expect(summary.points.textContent).not.toContain("2.00000");

            panel.addStopButton.click();
            map.handlers.click({ lngLat: { lng: 5, lat: 6 } });
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
            await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
            expect(listed()).toEqual([
                ["start", "Start"],
                ["stop", "Stop 1"],
                ["destination", "Destination"]
            ]);

            const transfer = { value: "", setData(_type, value) { this.value = value; }, getData() { return this.value; } };
            const dragStart = new Event("dragstart", { bubbles: true });
            Object.defineProperty(dragStart, "dataTransfer", { value: transfer });
            panel.pointsList.querySelectorAll(".routing-point-row")[1].dispatchEvent(dragStart);
            const drop = new Event("drop", { bubbles: true });
            Object.defineProperty(drop, "dataTransfer", { value: transfer });
            panel.pointsList.querySelectorAll(".routing-point-row")[2].dispatchEvent(drop);
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
            await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
            expect(listed()).toEqual([
                ["start", "Start"],
                ["stop", "Stop 1"],
                ["destination", "Destination"]
            ]);
            expect(JSON.parse(fetch.mock.calls[2][1].body).coordinates).toEqual([[1, 2], [3, 4], [5, 6]]);

            panel.pointsList.querySelector('[aria-label="Remove stop 1"]').click();
            await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
            await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
            expect(listed()).toEqual([
                ["start", "Start"],
                ["destination", "Destination"]
            ]);
        });
    });

    describe("summary actions", () => {
        async function showRoute({ onMenuOpen = vi.fn(), map = makeMap() } = {}) {
            const panel = makePanel();
            const summary = makeSummary();
            const { maplibregl, marker } = makeMaplibreMocks();
            global.fetch = vi.fn().mockImplementation(async () => routeResponse(1200, 540));
            const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary, onMenuOpen, onStatus: vi.fn() });
            controller.open();
            selectStartAndDestination(panel, map);
            await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
            return { map, panel, summary, controller, marker, onMenuOpen };
        }

        it("Fit route fits the map to the route bounds with the sheet height as bottom padding", async () => {
            const { map, summary } = await showRoute();
            map.fitBounds.mockClear();

            summary.fitButton.click();

            expect(map.fitBounds).toHaveBeenCalledTimes(1);
            const [bounds, options] = map.fitBounds.mock.calls[0];
            expect(bounds).toEqual([[1, 2], [3, 4]]);
            expect(options.padding.bottom).toBeGreaterThan(120);
            expect(options.padding.top).toBeLessThan(options.padding.bottom);
            expect(options.padding.left).toBe(options.padding.top);
            expect(options.padding.right).toBe(options.padding.top);
        });

        it("Fit route uses only the fixed margin as bottom padding on desktop, where the card is at the side", async () => {
            stubDesktop(true);
            const { map, summary } = await showRoute();
            map.fitBounds.mockClear();

            summary.fitButton.click();

            expect(map.fitBounds.mock.calls[0][1].padding).toEqual({ top: 40, right: 40, bottom: 40, left: 40 });
        });

        it("fits very long routes without overflowing the call stack", async () => {
            const map = makeMap();
            const panel = makePanel();
            const { maplibregl } = makeMaplibreMocks();
            const coordinates = Array.from({ length: 300000 }, (_, index) => [10 + index / 1e6, 47 - index / 1e6]);
            global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [{ geometry: { type: "LineString", coordinates }, properties: { summary: { distance: 1, duration: 1 } } }] }) });
            const controller = createRoutingController({ map, maplibregl, apiKey: "test", panel, summary: makeSummary(), onStatus: vi.fn() });

            controller.open();
            selectStartAndDestination(panel, map);

            await vi.waitFor(() => expect(map.fitBounds).toHaveBeenCalledTimes(1));
            const [[west, south], [east, north]] = map.fitBounds.mock.calls[0][0];
            expect(west).toBe(10);
            expect(north).toBe(47);
            expect(east).toBeCloseTo(10.299999);
            expect(south).toBeCloseTo(46.700001);
        });

        it("auto-fits once per newly calculated route, not when the route re-renders after a style change", async () => {
            const map = makeStyleResetMap();
            const { controller, marker } = await showRoute({ map });
            expect(map.fitBounds).toHaveBeenCalledTimes(1);
            expect(map.fitBounds.mock.calls[0][1].padding.bottom).toBeGreaterThan(120);

            map.resetStyle();
            controller.ensureAfterStyleLoad();
            controller.open();
            expect(map.fitBounds).toHaveBeenCalledTimes(1);

            // Dragging a pin recalculates the route, which fits again.
            const dragEnd = marker.on.mock.calls.find(([name]) => name === "dragend")[1];
            marker.getLngLat = () => ({ lng: 5, lat: 6 });
            dragEnd();
            await vi.waitFor(() => expect(map.fitBounds).toHaveBeenCalledTimes(2));
        });

        it("Edit opens the menu on the Routing section and keeps the route", async () => {
            const { summary, onMenuOpen, map } = await showRoute();
            onMenuOpen.mockClear();
            map.source.setData.mockClear();

            summary.editButton.click();

            expect(onMenuOpen).toHaveBeenCalledTimes(1);
            expect(summary.root.hidden).toBe(false);
            expect(map.source.setData).not.toHaveBeenCalled();
        });

        it("Clear removes the route, the pins and the sheet", async () => {
            const { map, summary, panel, marker } = await showRoute();
            marker.remove.mockClear();

            summary.clearButton.click();

            expect(summary.root.hidden).toBe(true);
            expect(marker.remove).toHaveBeenCalled();
            expect(map.source.setData).toHaveBeenLastCalledWith({ type: "FeatureCollection", features: [] });
            expect(panel.startField.textContent).toBe("Select start on map");
        });

        it("renders Fit route, Edit and Clear as focusable buttons with accessible names on the map page", () => {
            document.documentElement.innerHTML = readFileSync(resolve(process.cwd(), "src/index.html"), "utf8");
            const actions = document.getElementById("routeSummaryActions");
            const buttons = [...actions.querySelectorAll("button")];

            expect(actions.hidden).toBe(false);
            expect(buttons.map((button) => button.id)).toEqual(["routeSummaryFitButton", "routeSummaryEditButton", "routeSummaryClearButton"]);
            buttons.forEach((button) => {
                expect(button.type).toBe("button");
                expect(button.tabIndex).toBe(0);
                expect(button.getAttribute("aria-label")).toContain(button.textContent.trim());
            });
        });
    });

    it.each(["success", "failure"])("ignores stale decoding %s after a newer route succeeds", async (outcome) => {
        const oldBody = deferred();
        const json = vi.fn(() => oldBody.promise);
        vi.stubGlobal("fetch", vi.fn()
            .mockResolvedValueOnce({ ok: true, json })
            .mockResolvedValueOnce({ ok: true, json: async () => routeBody(2400) }));
        const { map, panel, summary } = startRouting();
        await vi.waitFor(() => expect(json).toHaveBeenCalledOnce());
        panel.destinationField.click();
        map.handlers.click({ lngLat: { lng: 7, lat: 8 } });
        await vi.waitFor(() => expect(panel.distance.textContent).toBe("Distance: 2.4 km"));
        expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
        const accepted = map.source("walking-route").setData.mock.calls.at(-1)[0];
        const summaryText = summary.root.textContent;
        const fits = map.fitBounds.mock.calls.length;
        if (outcome === "success") oldBody.resolve(routeBody(9000));
        else oldBody.reject(new Error("late decoding failure"));
        await settle();
        expect(panel.distance.textContent).toBe("Distance: 2.4 km");
        expect(panel.status.textContent).toBe("");
        expect(map.source("walking-route").setData.mock.calls.at(-1)[0]).toBe(accepted);
        expect(summary.root.hidden).toBe(false);
        expect(summary.root.textContent).toBe(summaryText);
        expect(JSON.parse(fetch.mock.calls[1][1].body).coordinates).toEqual([[1, 2], [7, 8]]);
        expect(map.fitBounds).toHaveBeenCalledTimes(fits);
    });

    it.each(["clear", "close"])("suppresses pending success and failure after %s and reopening", async (action) => {
        for (const outcome of ["success", "failure"]) {
            const pending = deferred();
            vi.stubGlobal("fetch", vi.fn(() => pending.promise));
            const { map, panel, controller, summary } = startRouting();
            controller[action]();
            controller.open();
            if (outcome === "success") pending.resolve({ ok: true, json: async () => routeBody() });
            else pending.reject(new Error("late network failure"));
            await settle();
            expect(map.source("walking-route")).toBeUndefined();
            expect(summary.root.hidden).toBe(true);
            expect(panel.status.textContent).toBe("");
            expect(panel.distance.hidden).toBe(true);
        }
    });

    it("clears the previous route on profile change and retains points when recalculation fails", async () => {
        const pending = deferred();
        vi.stubGlobal("fetch", vi.fn()
            .mockResolvedValueOnce({ ok: true, json: async () => routeBody() })
            .mockImplementationOnce(() => pending.promise));
        const { map, panel, summary } = startRouting();
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        panel.profile.value = "foot-walking";
        panel.profile.dispatchEvent(new Event("change"));
        expect(map.source("walking-route").setData.mock.calls.at(-1)[0].features).toEqual([]);
        expect(panel.distance.hidden).toBe(true);
        expect(panel.duration.hidden).toBe(true);
        expect(summary.root.hidden).toBe(true);
        pending.reject(new Error("offline"));
        await settle();
        expect(panel.status.textContent).toContain("Could not calculate");
        expect(panel.startField.textContent).toBe("Change start on map");
        expect(panel.destinationField.textContent).toBe("Change destination on map");
        expect(panel.pointsList.querySelectorAll(".routing-point-row")).toHaveLength(2);
    });

    it.each(["clear", "close", "points", "profile", "lookup"])("ignores location completions superseded by %s", async (action) => {
        const callbacks = [];
        vi.stubGlobal("navigator", {
            onLine: true,
            geolocation: { getCurrentPosition: (success, failure) => callbacks.push({ success, failure }) }
        });
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const { map, panel, controller } = startRouting();
        await settle();
        panel.currentLocationButton.click();
        if (action === "clear" || action === "close") {
            controller[action]();
            controller.open();
        } else if (action === "points") {
            panel.startField.click();
            map.handlers.click({ lngLat: { lng: 9, lat: 10 } });
        } else if (action === "profile") {
            panel.profile.value = "foot-walking";
            panel.profile.dispatchEvent(new Event("change"));
        } else {
            panel.currentLocationButton.click();
        }
        await settle();
        const before = { start: panel.startField.textContent, status: panel.status.textContent, calls: fetch.mock.calls.length };
        callbacks[0].success({ coords: { longitude: 50, latitude: 60 } });
        callbacks[0].failure();
        await settle();
        expect(panel.startField.textContent).toBe(before.start);
        expect(panel.status.textContent).toBe(before.status);
        expect(fetch).toHaveBeenCalledTimes(before.calls);
        if (action === "lookup") {
            callbacks[1].success({ coords: { longitude: 11, latitude: 12 } });
            await settle();
            expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).coordinates[0]).toEqual([11, 12]);
        }
    });

    it("restores accepted geometry after style reload without another calculation", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const { map, controller } = startRouting();
        await vi.waitFor(() => expect(map.source("walking-route")).toBeDefined());
        const accepted = map.source("walking-route").definition.data;
        map.resetStyle();
        controller.ensureAfterStyleLoad();
        expect(map.source("walking-route").definition.data).toBe(accepted);
        expect(fetch).toHaveBeenCalledOnce();
    });

    describe("result validation", () => {
        const line = { type: "LineString", coordinates: [[1, 2], [3, 4]] };
        const totals = { summary: { distance: 1200, duration: 540 } };

        it.each([
            ["no route", undefined],
            ["no geometry", { properties: totals }],
            ["another geometry type", { geometry: { type: "Point", coordinates: [1, 2] }, properties: totals }],
            ["an empty line", { geometry: { type: "LineString", coordinates: [] }, properties: totals }],
            ["a single position", { geometry: { type: "LineString", coordinates: [[1, 2]] }, properties: totals }],
            ["missing coordinates", { geometry: { type: "LineString" }, properties: totals }],
            ["a non-numeric position", { geometry: { type: "LineString", coordinates: [[1, 2], [null, "4"]] }, properties: totals }],
            ["an out-of-range position", { geometry: { type: "LineString", coordinates: [[1, 2], [3, 91]] }, properties: totals }],
            ["an empty part in a multi-line", { geometry: { type: "MultiLineString", coordinates: [[[1, 2], [3, 4]], []] }, properties: totals }],
            ["no properties", { geometry: line }],
            ["no totals", { geometry: line, properties: {} }],
            ["no distance", { geometry: line, properties: { summary: { duration: 540 } } }],
            ["no duration", { geometry: line, properties: { summary: { distance: 1200 } } }],
            ["a text distance", { geometry: line, properties: { summary: { distance: "1200", duration: 540 } } }],
            ["a negative duration", { geometry: line, properties: { summary: { distance: 1200, duration: -1 } } }]
        ])("rejects a response with %s before anything is drawn or shown", async (_, feature) => {
            vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: feature ? [feature] : [] }) }));
            const { map, panel, controller, summary, marker, maplibregl } = startRouting();
            await settle();

            expect(panel.status.textContent).toBe(routeFailure);
            const pins = maplibregl.Marker.mock.calls.length;
            const removedPins = marker.remove.mock.calls.length;
            expect(pins - removedPins).toBe(2);

            map.resetStyle();
            controller.ensureAfterStyleLoad();
            controller.open();
            expect(map.addSource).not.toHaveBeenCalled();
            expect(map.fitBounds).not.toHaveBeenCalled();
            expect(panel.distance.hidden).toBe(true);
            expect(panel.duration.hidden).toBe(true);
            expect(panel.roundTrip.hidden).toBe(true);
            expect(summary.root.hidden).toBe(true);
            expect(panel.pointsList.children).toHaveLength(2);
        });

        it.each([
            ["zero distance and duration", { geometry: { type: "LineString", coordinates: [[1, 2], [1, 2]] }, properties: { summary: { distance: 0, duration: 0 } } }, "0 m"],
            ["a multi-line without elevation or segments", { geometry: { type: "MultiLineString", coordinates: [[[1, 2], [2, 3]], [[2, 3], [3, 4]]] }, properties: totals }, "1.2 km"]
        ])("accepts a route with %s", async (_, feature, distance) => {
            vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [feature] }) }));
            const { map, panel, summary } = startRouting();
            await settle();

            expect(panel.status.textContent).toBe("");
            expect(map.source("walking-route").definition.data.features).toEqual([feature]);
            expect(panel.distance.textContent).toBe(`Distance: ${distance}`);
            expect(summary.root.hidden).toBe(false);
            expect(summary.distance.textContent).toBe(distance);
        });
    });

    it("accepts a route that arrives while the map style loads and draws it when the style is ready", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const map = makeStyleResetMap();
        const addSource = map.addSource.getMockImplementation();
        const getStyle = map.getStyle;
        map.getStyle = () => undefined;
        map.isStyleLoaded = () => false;
        map.addSource.mockImplementation(() => { throw new Error("Style is not done loading."); });
        const { panel, controller, summary } = startRouting({ map });
        await settle();
        expect(panel.status.textContent).toBe("");
        expect(summary.root.hidden).toBe(false);
        expect(() => controller.open()).not.toThrow();

        map.getStyle = getStyle;
        map.addSource.mockImplementation(addSource);
        controller.ensureAfterStyleLoad();
        expect(map.source("walking-route").definition.data.features).toHaveLength(1);
        expect(fetch).toHaveBeenCalledOnce();
    });

    it("draws a route on a ready style while its tiles are still loading", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const map = makeStyleResetMap();
        map.isStyleLoaded = () => false;
        const { summary } = startRouting({ map });
        await settle();
        expect(map.source("walking-route").definition.data.features).toHaveLength(1);
        expect(summary.root.hidden).toBe(false);
    });

    it("keeps a location lookup started during a calculation that then fails", async () => {
        const pending = deferred();
        const lookups = [];
        vi.stubGlobal("navigator", { onLine: true, geolocation: { getCurrentPosition: (success) => lookups.push(success) } });
        vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(() => pending.promise)
            .mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const { panel } = startRouting();
        panel.currentLocationButton.click();
        pending.reject(new Error("offline"));
        await settle();
        lookups[0]({ coords: { longitude: 11, latitude: 12 } });
        await settle();
        expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).coordinates).toEqual([[11, 12], [3, 4]]);
    });

    it("keeps no route when drawing it fails", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const map = makeStyleResetMap();
        const addLayer = map.addLayer.getMockImplementation();
        map.isStyleLoaded = () => false;
        map.addLayer.mockImplementation(() => { throw new Error("drawing failed"); });
        const { panel, controller, summary } = startRouting({ map });
        await settle();
        expect(panel.status.textContent).toBe(routeFailure);

        map.addLayer.mockImplementation(addLayer);
        map.resetStyle();
        controller.ensureAfterStyleLoad();
        controller.open();
        expect(map.source("walking-route")).toBeUndefined();
        expect(summary.root.hidden).toBe(true);
        expect(panel.distance.hidden).toBe(true);
        expect(panel.pointsList.children).toHaveLength(2);
    });

    describe("failures while the menu is closed", () => {
        const failed = { ok: false, json: async () => ({}) };
        const success = () => ({ ok: true, json: async () => routeBody() });
        const dragPin = (marker) => {
            marker.getLngLat = () => ({ lng: 5, lat: 6 });
            marker.on.mock.calls.at(-1)[1]();
        };

        async function setupRoute({ menuOpen = false } = {}) {
            const menu = { open: menuOpen };
            const request = vi.fn().mockImplementation(async () => success());
            vi.stubGlobal("fetch", request);
            const connection = { onLine: true };
            vi.stubGlobal("navigator", connection);
            const routing = startRouting({ isMenuOpen: () => menu.open });
            await settle();
            expect(routing.summary.root.hidden).toBe(false);
            routing.onStatus.mockClear();
            return { ...routing, menu, request, connection };
        }

        const triggers = {
            "map pick": ({ panel, map }) => {
                panel.destinationField.click();
                map.handlers.click({ lngLat: { lng: 7, lat: 8 } });
            },
            "nearby shortcut": ({ controller }) => controller.setPoint("destination", [7, 8]),
            "point drag": ({ marker }) => dragPin(marker),
            "summary reversal": ({ summary }) => summary.reverseButton.click()
        };

        for (const [name, trigger] of Object.entries(triggers)) {
            it(`shows one toast when a ${name} fails`, async () => {
                const routing = await setupRoute();
                routing.request.mockResolvedValue(failed);
                trigger(routing);
                await settle();
                await settle();
                expect(toasts(routing.onStatus, routeFailure)).toBe(1);
                expect(routing.panel.status.textContent).toBe(routeFailure);
                expect(routing.panel.pointsList.children).toHaveLength(2);
                expect(routing.map.source("walking-route").setData.mock.calls.at(-1)[0].features).toEqual([]);
            });

            it(`shows one toast when a ${name} happens offline`, async () => {
                const routing = await setupRoute();
                routing.connection.onLine = false;
                trigger(routing);
                await settle();
                expect(toasts(routing.onStatus, routeOffline)).toBe(1);
                expect(routing.panel.status.textContent).toBe(routeOffline);
                expect(routing.request).toHaveBeenCalledOnce();
            });
        }

        it("keeps the failure in the panel only while the menu is open", async () => {
            const { panel, request, onStatus } = await setupRoute({ menuOpen: true });
            request.mockResolvedValue(failed);
            panel.profile.dispatchEvent(new Event("change"));
            await settle();
            await settle();
            expect(panel.status.textContent).toBe(routeFailure);
            expect(onStatus).not.toHaveBeenCalled();
        });

        it("shows the toast when the tap that failed offline also closes the menu", async () => {
            const { marker, menu, connection, onStatus } = await setupRoute({ menuOpen: true });
            connection.onLine = false;
            dragPin(marker);
            menu.open = false;
            await settle();
            expect(toasts(onStatus, routeOffline)).toBe(1);
        });

        it("does not repeat the offline toast when the menu reopens after a start pick", async () => {
            const { panel, map, controller, connection, onStatus } = await setupRoute();
            connection.onLine = false;
            panel.startField.click();
            map.handlers.click({ lngLat: { lng: 5, lat: 6 } });
            await settle();
            controller.open();
            expect(toasts(onStatus, routeOffline)).toBe(1);
            expect(panel.status.textContent).toBe(routeOffline);
        });

        it("shows no toast for a superseded or cleared calculation", async () => {
            const { request, connection, controller, summary, onStatus } = await setupRoute();
            const superseded = deferred();
            request.mockImplementationOnce(() => superseded.promise);
            controller.setPoint("destination", [7, 8]);
            controller.setPoint("destination", [9, 10]);
            superseded.reject(new Error("late failure"));
            await settle();
            expect(summary.root.hidden).toBe(false);

            connection.onLine = false;
            controller.setPoint("destination", [7, 8]);
            controller.clear();
            await settle();
            expect(onStatus).not.toHaveBeenCalled();
        });
    });

    it.each(["start", "destination", "stop"])("cancels an unfinished %s pick without losing the route", async (type) => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => routeBody() }));
        const { map, panel, controller, summary } = startRouting();
        await vi.waitFor(() => expect(summary.root.hidden).toBe(false));
        ({ start: panel.startField, destination: panel.destinationField, stop: panel.addStopButton })[type].click();
        expect(panel.status.textContent).toBe("Tap a location on the map.");

        controller.cancelSelection();
        map.handlers.click({ lngLat: { lng: 9, lat: 9 } });
        await settle();

        expect(controller.isSelecting).toBe(false);
        expect(panel.status.textContent).toBe("");
        expect(fetch).toHaveBeenCalledOnce();
        expect(panel.pointsList.children).toHaveLength(2);
        expect(summary.root.hidden).toBe(false);
    });

    it("keeps an unrelated routing status when a pick is cancelled", () => {
        vi.stubGlobal("navigator", { onLine: true, geolocation: { getCurrentPosition: vi.fn() } });
        const panel = makePanel();
        const controller = createRoutingController({ map: makeMap(), ...makeMaplibreMocks(), panel, apiKey: "test", onStatus: vi.fn() });
        controller.open();
        panel.startField.click();
        panel.currentLocationButton.click();
        controller.cancelSelection();
        expect(panel.status.textContent).toBe("Requesting your current location…");
    });

    it("announces a route pick only when it begins", () => {
        const panel = makePanel();
        const map = makeMap();
        const onSelectionStart = vi.fn();
        const controller = createRoutingController({ map, ...makeMaplibreMocks(), panel, apiKey: "", onStatus: vi.fn(), onSelectionStart });
        controller.open();
        panel.destinationField.click();
        expect(onSelectionStart).not.toHaveBeenCalled();
        panel.startField.click();
        expect(onSelectionStart).toHaveBeenCalledOnce();
        map.handlers.click({ lngLat: { lng: 1, lat: 2 } });
        panel.destinationField.click();
        expect(onSelectionStart).toHaveBeenCalledTimes(2);
    });
});
