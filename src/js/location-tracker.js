const trackingIdleTimeoutMs = 15 * 60 * 1000;
const locationZoom = 18;
const followDurationMs = 160;
const locationSourceId = "user-location";
// The lowest location layer: insert other overlays before it to keep them below the marker.
export const locationBottomLayerId = "user-location-accuracy";
const locationAccuracyOutlineLayerId = "user-location-accuracy-outline";
const locationShadowLayerId = "user-location-shadow";
const locationEdgeLayerId = "user-location-edge";
const locationPointLayerId = "user-location-point";
const locationHeadingLayerId = "user-location-heading";
const headingImageId = "user-location-arrow";
const headingImagePixelRatio = 3;
const headingHoldMs = 10 * 1000;
const minHeadingDistanceMeters = 5;
const minProgressMeters = 1;
const minMovingSpeed = 0.7;
const earthRadiusMeters = 6371008.8;

function toRadians(degrees) {
    return degrees * Math.PI / 180;
}

function normalizeHeading(headingDegrees) {
    return (headingDegrees % 360 + 360) % 360;
}

function bearingBetween(previousCoords, currentCoords) {
    const [previousLng, previousLat] = previousCoords;
    const [currentLng, currentLat] = currentCoords;
    const previousLatRad = toRadians(previousLat);
    const currentLatRad = toRadians(currentLat);
    const deltaLngRad = toRadians(currentLng - previousLng);
    const y = Math.sin(deltaLngRad) * Math.cos(currentLatRad);
    const x =
        Math.cos(previousLatRad) * Math.sin(currentLatRad) -
        Math.sin(previousLatRad) * Math.cos(currentLatRad) * Math.cos(deltaLngRad);
    return normalizeHeading(Math.atan2(y, x) * 180 / Math.PI);
}

function distanceBetween(previousCoords, currentCoords) {
    const [previousLng, previousLat] = previousCoords;
    const [currentLng, currentLat] = currentCoords;
    const previousLatRad = toRadians(previousLat);
    const currentLatRad = toRadians(currentLat);
    const deltaLatRad = toRadians(currentLat - previousLat);
    const deltaLngRad = toRadians(currentLng - previousLng);

    const a =
        Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
        Math.cos(previousLatRad) * Math.cos(currentLatRad) *
            Math.sin(deltaLngRad / 2) * Math.sin(deltaLngRad / 2);
    return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function destinationPoint(center, bearingDegrees, distanceMeters) {
    const [lng, lat] = center;
    const lngRad = toRadians(lng);
    const latRad = toRadians(lat);
    const bearingRad = toRadians(bearingDegrees);
    const angularDistance = distanceMeters / earthRadiusMeters;

    const destinationLatRad = Math.asin(
        Math.sin(latRad) * Math.cos(angularDistance) +
            Math.cos(latRad) * Math.sin(angularDistance) * Math.cos(bearingRad)
    );
    const destinationLngRad =
        lngRad +
        Math.atan2(
            Math.sin(bearingRad) * Math.sin(angularDistance) * Math.cos(latRad),
            Math.cos(angularDistance) - Math.sin(latRad) * Math.sin(destinationLatRad)
        );

    return [
        ((destinationLngRad * 180 / Math.PI + 540) % 360) - 180,
        destinationLatRad * 180 / Math.PI
    ];
}

function createCirclePolygon(center, radiusMeters, steps = 48) {
    const coordinates = [];
    for (let index = 0; index <= steps; index += 1) {
        coordinates.push(destinationPoint(center, index * (360 / steps), radiusMeters));
    }
    return coordinates;
}

// Signed distance from a point to a closed polygon; negative inside.
function signedDistanceToPolygon(x, y, vertices) {
    let distanceSquared = Infinity;
    let inside = false;
    vertices.forEach(([startX, startY], index) => {
        const [endX, endY] = vertices[(index + 1) % vertices.length];
        const edgeX = endX - startX;
        const edgeY = endY - startY;
        const along = ((x - startX) * edgeX + (y - startY) * edgeY) / (edgeX ** 2 + edgeY ** 2);
        const clamped = Math.min(Math.max(along, 0), 1);
        distanceSquared = Math.min(
            distanceSquared,
            (x - startX - edgeX * clamped) ** 2 + (y - startY - edgeY * clamped) ** 2
        );
        if ((startY > y) !== (endY > y) && x < startX + edgeX * (y - startY) / edgeY) inside = !inside;
    });
    return (inside ? -1 : 1) * Math.sqrt(distanceSquared);
}

// Dark arrowhead with a white outline, pointing north. The image is centered on
// the location so that rotating it swings the arrowhead around the dot.
function createHeadingImage() {
    const halfSize = 40;
    const outlineWidth = 2.5;
    const arrowhead = [[0, -35], [12, -18.5], [0, -22], [-12, -18.5]];
    const fillColor = [11, 24, 28];
    const size = halfSize * 2 * headingImagePixelRatio;
    const data = new Uint8ClampedArray(size * size * 4);
    const coverage = (distance) => Math.min(Math.max(0.5 - distance * headingImagePixelRatio, 0), 1);

    for (let row = 0; row < size; row += 1) {
        for (let column = 0; column < size; column += 1) {
            const distance = signedDistanceToPolygon(
                (column + 0.5) / headingImagePixelRatio - halfSize,
                (row + 0.5) / headingImagePixelRatio - halfSize,
                arrowhead
            );
            const fill = coverage(distance);
            const offset = (row * size + column) * 4;
            fillColor.forEach((channel, index) => {
                data[offset + index] = channel * fill + 255 * (1 - fill);
            });
            data[offset + 3] = 255 * coverage(distance - outlineWidth);
        }
    }

    return { width: size, height: size, data };
}

function createEmptyLocationFeatureCollection() {
    return { type: "FeatureCollection", features: [] };
}

// Bottom to top. The dot and arrow use fixed pixel sizes so they look the same at every zoom.
function createLocationLayers() {
    const layer = (id, type, kind, properties) => ({
        id,
        type,
        source: locationSourceId,
        filter: ["==", ["get", "kind"], kind],
        ...properties
    });

    return [
        layer(locationBottomLayerId, "fill", "accuracy", {
            paint: { "fill-color": "#17c08b", "fill-opacity": 0.1 }
        }),
        layer(locationAccuracyOutlineLayerId, "line", "accuracy", {
            paint: { "line-color": "#12a578", "line-width": 1.5, "line-opacity": 0.85 }
        }),
        layer(locationShadowLayerId, "circle", "point", {
            paint: {
                "circle-radius": 20,
                "circle-color": "#0b181c",
                "circle-opacity": 0.45,
                "circle-blur": 0.8,
                "circle-translate": [0, 2],
                "circle-pitch-scale": "viewport"
            }
        }),
        layer(locationEdgeLayerId, "circle", "point", {
            paint: {
                "circle-radius": 13,
                "circle-color": "#0b181c",
                "circle-pitch-scale": "viewport"
            }
        }),
        layer(locationPointLayerId, "circle", "point", {
            paint: {
                "circle-radius": 8,
                "circle-color": "#17c08b",
                "circle-stroke-color": "#ffffff",
                "circle-stroke-width": 4,
                "circle-pitch-scale": "viewport"
            }
        }),
        layer(locationHeadingLayerId, "symbol", "heading", {
            layout: {
                "icon-image": headingImageId,
                "icon-rotate": ["get", "heading"],
                "icon-rotation-alignment": "map",
                "icon-pitch-alignment": "viewport",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true
            }
        })
    ];
}

export class LocationTracker {
    constructor(map, { onStatus, onTrackingStateChange }) {
        this._map = map;
        this._onStatus = onStatus;
        this._onTrackingStateChange = onTrackingStateChange;

        this._watchId = null;
        this._following = true;
        this._lastLngLat = null;
        this._lastElevationFix = null;
        this._lastAccuracy = null;
        this._headingReference = null;
        this._headingProgress = 0;
        this._heading = null;
        this._headingTimeoutId = null;
        this._trackingIdleTimeoutId = null;
        this._currentFeatureCollection = createEmptyLocationFeatureCollection();
    }

    get isActive() {
        return this._watchId !== null;
    }

    get lastLngLat() {
        return this._lastLngLat;
    }

    get lastElevationFix() {
        return this._lastElevationFix;
    }

    get following() {
        return this._following;
    }

    set following(value) {
        this._following = value;
    }

    recenterOnLocation() {
        this._following = true;
        if (this._lastLngLat) {
            this._map.jumpTo({
                center: this._lastLngLat,
                zoom: Math.max(locationZoom, this._map.getZoom())
            });
        }
    }

    start() {
        if (this.isActive) return;
        if (!("geolocation" in navigator)) {
            this._onStatus("This browser does not support geolocation.");
            return;
        }

        this._following = true;
        this.clearLocation();
        this._onTrackingStateChange(true);
        this._onStatus("Requesting your current position...");
        this._scheduleIdleTimeout();

        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                if (this._watchId === watchId) this._handlePosition(position);
            },
            (error) => {
                if (this._watchId === watchId) this._handleError(error);
            },
            { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
        this._watchId = watchId;
    }

    stop(message) {
        if (this._watchId !== null) {
            navigator.geolocation.clearWatch(this._watchId);
            this._watchId = null;
        }

        this._clearIdleTimeout();
        this._clearHeading();
        this._onTrackingStateChange(false);

        if (message) {
            this._onStatus(message);
        }
    }

    clearLocation() {
        this._lastLngLat = null;
        this._lastElevationFix = null;
        this._clearHeading();
    }

    registerActivity() {
        if (this._watchId !== null) {
            this._scheduleIdleTimeout();
        }
    }

    _ensureOverlay() {
        const map = this._map;

        if (!map.getSource(locationSourceId)) {
            map.addSource(locationSourceId, {
                type: "geojson",
                data: this._currentFeatureCollection
            });
        }

        if (!map.hasImage(headingImageId)) {
            map.addImage(headingImageId, createHeadingImage(), { pixelRatio: headingImagePixelRatio });
        }

        createLocationLayers().forEach((layer) => {
            if (!map.getLayer(layer.id)) map.addLayer(layer);
        });
    }

    _syncOverlay() {
        const source = this._map.getSource(locationSourceId);
        if (source) {
            source.setData(this._currentFeatureCollection);
        }
    }

    _scheduleIdleTimeout() {
        this._clearIdleTimeout();
        this._trackingIdleTimeoutId = window.setTimeout(() => {
            this.clearLocation();
            this.stop("Location tracking stopped after 15 minutes of inactivity.");
        }, trackingIdleTimeoutMs);
    }

    _clearIdleTimeout() {
        window.clearTimeout(this._trackingIdleTimeoutId);
        this._trackingIdleTimeoutId = null;
    }

    _clearHeading() {
        window.clearTimeout(this._headingTimeoutId);
        this._headingTimeoutId = null;
        this._heading = null;
        // The next direction is measured from here, not from before the stop.
        this._setHeadingReference(this._lastLngLat);
        this._renderLocation();
    }

    _setHeadingReference(lngLat) {
        this._headingReference = lngLat;
        this._headingProgress = 0;
    }

    // Short steps accumulate: the reference point only advances once 5 m are covered.
    // Until then, getting further from it keeps an arrow that is already shown.
    _trackMovement(lngLat) {
        if (!this._headingReference) this._setHeadingReference(lngLat);
        const distance = distanceBetween(this._headingReference, lngLat);

        if (distance >= minHeadingDistanceMeters) {
            const derivedHeading = bearingBetween(this._headingReference, lngLat);
            this._setHeadingReference(lngLat);
            return { derivedHeading, progressed: true };
        }

        const progressed = distance >= this._headingProgress + minProgressMeters;
        if (progressed) this._headingProgress = distance;
        return { derivedHeading: null, progressed };
    }

    _updateHeading(lngLat, { heading, speed }) {
        const { derivedHeading, progressed } = this._trackMovement(lngLat);
        const isMoving = (Number.isFinite(speed) && speed > minMovingSpeed) || derivedHeading !== null;
        if (!isMoving && !(progressed && this._heading !== null)) return;

        const reportedHeading = isMoving && Number.isFinite(heading) ? normalizeHeading(heading) : null;
        this._heading = reportedHeading ?? derivedHeading ?? this._heading;
        window.clearTimeout(this._headingTimeoutId);
        this._headingTimeoutId = window.setTimeout(() => this._clearHeading(), headingHoldMs);
    }

    _renderLocation() {
        const features = [];
        const addFeature = (properties, type, coordinates) => {
            features.push({ type: "Feature", properties, geometry: { type, coordinates } });
        };

        if (this._lastLngLat) {
            addFeature({ kind: "accuracy" }, "Polygon", [createCirclePolygon(this._lastLngLat, this._lastAccuracy)]);
            addFeature({ kind: "point" }, "Point", this._lastLngLat);
            if (this._heading !== null) {
                addFeature({ kind: "heading", heading: this._heading }, "Point", this._lastLngLat);
            }
        }

        this._currentFeatureCollection = { type: "FeatureCollection", features };
        this._syncOverlay();
    }

    _handlePosition(position) {
        const lngLat = [position.coords.longitude, position.coords.latitude];
        const firstFix = this._lastLngLat === null;
        this._lastLngLat = lngLat;
        this._lastAccuracy = Math.max(position.coords.accuracy || 0, 8);
        this._updateHeading(lngLat, position.coords);
        this._renderLocation();
        this._lastElevationFix = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            altitude: position.coords.altitude,
            altitudeAccuracy: position.coords.altitudeAccuracy
        };

        if (this._following) {
            if (firstFix) this.recenterOnLocation();
            else this._map.easeTo({ center: lngLat, duration: followDurationMs });
        }
        if (firstFix) this._onStatus("Location shown on map.");
    }

    _handleError(error) {
        if (error.code === 2 || error.code === 3) {
            this._onStatus(error.code === 2
                ? "Location is temporarily unavailable. Waiting for a GPS fix."
                : "Location is taking longer than expected. Still looking for a GPS fix.");
            return;
        }

        this.clearLocation();
        this.stop(error.code === 1
            ? "Location access was denied. Enable permission in your browser settings and try again."
            : "Unable to determine your location.");
    }

    ensureOverlayAfterStyleLoad() {
        this._ensureOverlay();
        this._syncOverlay();
    }
}
