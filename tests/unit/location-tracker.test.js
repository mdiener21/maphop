import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { LocationTracker } from '../../src/js/location-tracker.js';

function makeMap() {
    const source = { setData: vi.fn() };
    return {
        getSource: vi.fn(() => source),
        addSource: vi.fn(),
        getLayer: vi.fn(() => null),
        addLayer: vi.fn(),
        getZoom: vi.fn(() => 15),
        jumpTo: vi.fn(),
        easeTo: vi.fn(),
        hasImage: vi.fn(() => false),
        addImage: vi.fn(),
        _source: source,
    };
}

function sendPosition(longitude, latitude) {
    const [onPosition] = navigator.geolocation.watchPosition.mock.calls[0];
    onPosition({ coords: { longitude, latitude, accuracy: 600 }, timestamp: Date.now() });
}

function sendFix({ longitude = 14.268, latitude, accuracy = 10, ...coords }) {
    const [onPosition] = navigator.geolocation.watchPosition.mock.lastCall;
    onPosition({ coords: { longitude, latitude, accuracy, ...coords }, timestamp: Date.now() });
}

function drawnFeature(map, kind) {
    return map._source.setData.mock.lastCall[0].features.find(({ properties }) => properties.kind === kind);
}

function startTracker() {
    const map = makeMap();
    const tracker = new LocationTracker(map, makeCallbacks());
    tracker.start();
    return { map, tracker };
}

function makeCallbacks() {
    return {
        onStatus: vi.fn(),
        onTrackingStateChange: vi.fn(),
    };
}

beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(global.navigator, 'geolocation', {
        value: {
            watchPosition: vi.fn(() => 42),
            clearWatch: vi.fn(),
        },
        configurable: true,
    });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('LocationTracker — initial state', () => {
    it('isActive is false before start()', () => {
        const tracker = new LocationTracker(makeMap(), makeCallbacks());
        expect(tracker.isActive).toBe(false);
    });
});

describe('LocationTracker — start()', () => {
    it('sets isActive to true', () => {
        const tracker = new LocationTracker(makeMap(), makeCallbacks());
        tracker.start();
        expect(tracker.isActive).toBe(true);
    });

    it('fires onTrackingStateChange(true)', () => {
        const cbs = makeCallbacks();
        new LocationTracker(makeMap(), cbs).start();
        expect(cbs.onTrackingStateChange).toHaveBeenCalledWith(true);
    });

    it('calls navigator.geolocation.watchPosition', () => {
        new LocationTracker(makeMap(), makeCallbacks()).start();
        expect(navigator.geolocation.watchPosition).toHaveBeenCalledOnce();
        expect(navigator.geolocation.watchPosition).toHaveBeenCalledWith(
            expect.any(Function), expect.any(Function),
            { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
    });

    it('reports unsupported when geolocation is absent', () => {
        // Replace navigator entirely so "geolocation" in navigator is false
        const original = global.navigator;
        Object.defineProperty(global, 'navigator', { value: {}, configurable: true });
        try {
            const cbs = makeCallbacks();
            new LocationTracker(makeMap(), cbs).start();
            expect(cbs.onStatus).toHaveBeenCalledWith(
                'This browser does not support geolocation.'
            );
        } finally {
            Object.defineProperty(global, 'navigator', { value: original, configurable: true });
        }
    });
});

describe('LocationTracker — centering and following', () => {
    it('zooms in on the first fix and follows movement without resetting zoom', () => {
        const map = makeMap();
        const tracker = new LocationTracker(map, makeCallbacks());
        tracker.start();
        sendPosition(14.268, 46.59026);
        expect(map.jumpTo).toHaveBeenCalledWith({ center: [14.268, 46.59026], zoom: 18 });

        sendPosition(14.2683, 46.5904);
        expect(map.easeTo).toHaveBeenCalledWith({ center: [14.2683, 46.5904], duration: 160 });
    });

    it('updates the last position while follow is paused and re-centers at a close zoom', () => {
        const map = makeMap();
        const tracker = new LocationTracker(map, makeCallbacks());
        tracker.start();
        sendPosition(14.268, 46.59026);
        tracker.following = false;
        sendPosition(14.2683, 46.5904);
        expect(map.easeTo).not.toHaveBeenCalled();

        map.getZoom.mockReturnValue(19);
        tracker.recenterOnLocation();
        expect(map.jumpTo).toHaveBeenLastCalledWith({ center: [14.2683, 46.5904], zoom: 19 });
        sendPosition(14.2686, 46.5906);
        expect(map.easeTo).toHaveBeenLastCalledWith({ center: [14.2686, 46.5906], duration: 160 });
    });
});

describe('LocationTracker — stop()', () => {
    it('sets isActive to false', () => {
        const tracker = new LocationTracker(makeMap(), makeCallbacks());
        tracker.start();
        tracker.stop();
        expect(tracker.isActive).toBe(false);
    });

    it('fires onTrackingStateChange(false)', () => {
        const cbs = makeCallbacks();
        const tracker = new LocationTracker(makeMap(), cbs);
        tracker.start();
        cbs.onTrackingStateChange.mockClear();
        tracker.stop('Done.');
        expect(cbs.onTrackingStateChange).toHaveBeenCalledWith(false);
    });

    it('passes an optional message to onStatus', () => {
        const cbs = makeCallbacks();
        const tracker = new LocationTracker(makeMap(), cbs);
        tracker.start();
        tracker.stop('Stopped.');
        expect(cbs.onStatus).toHaveBeenCalledWith('Stopped.');
    });

    it('calls geolocation.clearWatch', () => {
        const tracker = new LocationTracker(makeMap(), makeCallbacks());
        tracker.start();
        tracker.stop();
        expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(42);
    });
});

describe('LocationTracker — idle timeout', () => {
    it('stops tracking after 15 minutes of inactivity', () => {
        const cbs = makeCallbacks();
        const tracker = new LocationTracker(makeMap(), cbs);
        tracker.start();
        vi.advanceTimersByTime(15 * 60 * 1000);
        expect(tracker.isActive).toBe(false);
        expect(cbs.onStatus).toHaveBeenCalledWith(
            'Location tracking stopped after 15 minutes of inactivity.'
        );
    });

    it('registerActivity resets the idle timer', () => {
        const tracker = new LocationTracker(makeMap(), makeCallbacks());
        tracker.start();
        vi.advanceTimersByTime(14 * 60 * 1000);
        tracker.registerActivity();
        vi.advanceTimersByTime(14 * 60 * 1000);
        expect(tracker.isActive).toBe(true); // timer was reset, not yet expired
    });
});

describe('LocationTracker — error handling', () => {
    it('shows permission-denied message for error code 1', () => {
        const cbs = makeCallbacks();
        const tracker = new LocationTracker(makeMap(), cbs);
        tracker.start();
        const errorHandler = navigator.geolocation.watchPosition.mock.calls[0][1];
        errorHandler({ code: 1 });
        expect(cbs.onStatus).toHaveBeenCalledWith(
            'Location access was denied. Enable permission in your browser settings and try again.'
        );
    });

    it('shows position-unavailable message for error code 2', () => {
        const cbs = makeCallbacks();
        const tracker = new LocationTracker(makeMap(), cbs);
        tracker.start();
        const errorHandler = navigator.geolocation.watchPosition.mock.calls[0][1];
        errorHandler({ code: 2 });
        expect(cbs.onStatus).toHaveBeenCalledWith(
            'Location is temporarily unavailable. Waiting for a GPS fix.'
        );
        expect(tracker.isActive).toBe(true);
    });

    it('keeps following after a temporary timeout', () => {
        const cbs = makeCallbacks();
        const map = makeMap();
        const tracker = new LocationTracker(map, cbs);
        tracker.start();
        sendPosition(14.268, 46.59026);
        const errorHandler = navigator.geolocation.watchPosition.mock.calls[0][1];
        errorHandler({ code: 3 });
        expect(cbs.onStatus).toHaveBeenCalledWith(
            'Location is taking longer than expected. Still looking for a GPS fix.'
        );
        expect(tracker.isActive).toBe(true);
        expect(tracker.lastLngLat).toEqual([14.268, 46.59026]);
        sendPosition(14.2683, 46.5904);
        expect(map.easeTo).toHaveBeenLastCalledWith({ center: [14.2683, 46.5904], duration: 160 });
    });

    it('shows a generic message for unknown error codes', () => {
        const cbs = makeCallbacks();
        const tracker = new LocationTracker(makeMap(), cbs);
        tracker.start();
        const errorHandler = navigator.geolocation.watchPosition.mock.calls[0][1];
        errorHandler({ code: 99 });
        expect(cbs.onStatus).toHaveBeenCalledWith('Unable to determine your location.');
    });
});

describe('LocationTracker — marker overlay', () => {
    function addedLayers(map) {
        return Object.fromEntries(map.addLayer.mock.calls.map(([layer]) => [layer.id, layer]));
    }

    it('draws the dot and arrow at a fixed screen size', () => {
        const map = makeMap();
        new LocationTracker(map, makeCallbacks()).ensureOverlayAfterStyleLoad();
        const layers = addedLayers(map);

        const heading = layers['user-location-heading'];
        expect(heading.type).toBe('symbol');
        expect(heading.layout).toMatchObject({
            'icon-rotate': ['get', 'heading'],
            'icon-rotation-alignment': 'map',
            'icon-pitch-alignment': 'viewport',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true
        });
        expect(layers['user-location-point'].type).toBe('circle');
        expect(layers['user-location-point'].paint['circle-pitch-scale']).toBe('viewport');
        expect(JSON.stringify(Object.values(layers))).not.toContain('"zoom"');
    });

    it('registers an arrow image that leaves the dot uncovered', () => {
        const map = makeMap();
        new LocationTracker(map, makeCallbacks()).ensureOverlayAfterStyleLoad();
        const [id, { width, height, data }] = map.addImage.mock.lastCall;
        expect(id).toBe(addedLayers(map)['user-location-heading'].layout['icon-image']);
        expect(data).toHaveLength(width * height * 4);

        const alphaAt = (x, y) => data[(Math.floor(y * height) * width + Math.floor(x * width)) * 4 + 3];
        expect(alphaAt(0.5, 0.5)).toBe(0);
        expect(alphaAt(0.5, 0.2)).toBe(255); // arrowhead points up, i.e. north before rotation
        expect(alphaAt(0.5, 0.8)).toBe(0);
    });

    it('adds the image again only when a new style has dropped it', () => {
        const map = makeMap();
        const tracker = new LocationTracker(map, makeCallbacks());
        tracker.ensureOverlayAfterStyleLoad();
        map.hasImage.mockReturnValue(true);
        tracker.ensureOverlayAfterStyleLoad();
        expect(map.addImage).toHaveBeenCalledTimes(1);
        map.hasImage.mockReturnValue(false);
        tracker.ensureOverlayAfterStyleLoad();
        expect(map.addImage).toHaveBeenCalledTimes(2);
    });
});

describe('LocationTracker — direction of travel', () => {
    // 0.00001 degrees of latitude is about 1.1 m.
    it('uses the device heading while moving', () => {
        const { map } = startTracker();
        sendFix({ latitude: 46.59, heading: 90, speed: 1.4 });
        expect(drawnFeature(map, 'heading')).toMatchObject({
            properties: { heading: 90 },
            geometry: { type: 'Point', coordinates: [14.268, 46.59] }
        });
    });

    it('ignores a device heading while stationary', () => {
        const { map } = startTracker();
        sendFix({ latitude: 46.59, heading: 0, speed: 0 });
        expect(drawnFeature(map, 'point')).toBeDefined();
        expect(drawnFeature(map, 'heading')).toBeUndefined();
    });

    it('derives the heading once several short steps add up to 5 m', () => {
        const { map } = startTracker();
        sendFix({ latitude: 46.59 });
        sendFix({ latitude: 46.58998 });
        sendFix({ latitude: 46.58996 });
        expect(drawnFeature(map, 'heading')).toBeUndefined();
        sendFix({ latitude: 46.58995 });
        expect(drawnFeature(map, 'heading').properties.heading).toBeCloseTo(180);
    });

    it('keeps the last heading for 10 seconds after movement stops', () => {
        const { map } = startTracker();
        sendFix({ latitude: 46.59, heading: 90, speed: 1.4 });
        vi.advanceTimersByTime(6000);
        sendFix({ latitude: 46.59, heading: 0, speed: 0 });
        expect(drawnFeature(map, 'heading').properties.heading).toBe(90);

        vi.advanceTimersByTime(3999);
        expect(drawnFeature(map, 'heading')).toBeDefined();
        vi.advanceTimersByTime(1);
        expect(drawnFeature(map, 'heading')).toBeUndefined();
        expect(drawnFeature(map, 'point')).toBeDefined();
    });

    it('keeps the arrow while the device still reports movement without a heading', () => {
        const { map } = startTracker();
        sendFix({ latitude: 46.59, heading: 90, speed: 1.4 });
        vi.advanceTimersByTime(8000);
        sendFix({ latitude: 46.59001, heading: null, speed: 1 });
        vi.advanceTimersByTime(8000);
        expect(drawnFeature(map, 'heading').properties.heading).toBe(90);
    });

    // Fixes once per second heading north, without a device heading or speed.
    function walkNorth(metersPerSecond, seconds, onFix = () => {}) {
        for (let second = 0; second <= seconds; second += 1) {
            if (second > 0) vi.advanceTimersByTime(1000);
            sendFix({ latitude: 46.59 + metersPerSecond * second / 111195 });
            onFix(second);
        }
    }

    it('counts the 10 seconds from the last movement, not from the last 5 m step', () => {
        const { map } = startTracker();
        walkNorth(1.05, 14);
        vi.advanceTimersByTime(8500);
        expect(drawnFeature(map, 'heading')).toBeDefined();
        vi.advanceTimersByTime(1500);
        expect(drawnFeature(map, 'heading')).toBeUndefined();
    });

    it('keeps the arrow steady at a slow walking pace', () => {
        const { map } = startTracker();
        const missing = [];
        walkNorth(0.4, 60, (second) => {
            if (second >= 13 && !drawnFeature(map, 'heading')) missing.push(second);
        });
        expect(missing).toEqual([]);
    });

    it('measures a new direction from where movement stopped', () => {
        const { map } = startTracker();
        walkNorth(1.1, 9);
        vi.advanceTimersByTime(60_000);
        const latitude = 46.59 + 1.1 * 9 / 111195;
        sendFix({ latitude, longitude: 14.268013 }); // 1 m east
        expect(drawnFeature(map, 'heading')).toBeUndefined();
        sendFix({ latitude, longitude: 14.26807 }); // 5.3 m east
        expect(drawnFeature(map, 'heading').properties.heading).toBeCloseTo(90, 0);
    });

    it('drops the heading and its timer when the location is cleared', () => {
        const { map, tracker } = startTracker();
        sendFix({ latitude: 46.59, heading: 90, speed: 1.4 });
        tracker.clearLocation();
        tracker.stop();
        expect(map._source.setData.mock.lastCall[0].features).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);

        tracker.start();
        sendFix({ latitude: 46.6, speed: 0 });
        expect(drawnFeature(map, 'heading')).toBeUndefined();
    });

    it('removes the arrow on stop()', () => {
        const { map, tracker } = startTracker();
        sendFix({ latitude: 46.59, heading: 90, speed: 1.4 });
        tracker.stop();
        expect(drawnFeature(map, 'heading')).toBeUndefined();
        expect(vi.getTimerCount()).toBe(0);
    });
});
