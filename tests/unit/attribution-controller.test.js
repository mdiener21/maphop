import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAttributionController } from "../../src/js/map/attribution-controller.js";
import { createBaseMapConfigs } from "../../src/js/map/base-map-registry.js";

function makeController(baseMapConfigs) {
    const attributionText = document.createElement("p");

    const controller = createAttributionController({
        attributionText,
        baseMapConfigs
    });

    return { attributionText, controller };
}

const baseMapConfigs = {
    bergfex: {
        attribution: [
            { type: "link", label: "Bergfex", href: "https://example.com/bergfex", prefix: "© " },
            { type: "text", value: "Imagery" },
            { type: "link", label: "OpenStreetMap contributors", href: "https://example.com/osm", prefix: "© " }
        ]
    }
};

beforeEach(() => {
    document.body.replaceChildren();
});

describe("createAttributionController", () => {
    afterEach(() => vi.useRealTimers());

    it("dates BKG credit only on successful TopPlusOpen tile loads", () => {
        const maps = createBaseMapConfigs("");
        const { controller, attributionText } = makeController(maps);
        const source = maps.topplusopen.style.sources.basemap;
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 31, 12));
        controller.update("topplusopen", false);
        controller.onSourceData({ source, tile: { state: "loaded" } });
        expect(attributionText.textContent).toBe("© BKG (2026) dl-de/by-2-0, Datenquellen");
        expect([...attributionText.querySelectorAll("a")].map(link => link.href)).toEqual([
            "https://www.bkg.bund.de/",
            "https://www.govdata.de/dl-de/by-2-0",
            "https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_topplusopen.html"
        ]);
        vi.setSystemTime(new Date(2027, 0, 1, 12));
        controller.onSourceData({ source });
        controller.onSourceData({ source, tile: { state: "errored" } });
        controller.onSourceData({ source: maps.mtbmap.style.sources.basemap, tile: { state: "loaded" } });
        controller.update("topplusopen", true);
        expect(attributionText.textContent).toContain("(2026)");
        controller.onSourceData({ source, tile: { state: "loaded" } });
        expect(attributionText.textContent).toContain("© BKG (2027)");
        expect(attributionText.textContent).toContain("Terrain © Mapterhorn");
    });

    it("keeps search attribution with the selected pin across style and terrain changes", () => {
        const { attributionText, controller } = makeController(baseMapConfigs);
        controller.update("bergfex", false, true);
        expect(attributionText.textContent).toContain("Search by openrouteservice");
        controller.update("bergfex", true, true);
        expect(attributionText.textContent).toContain("Search by openrouteservice");
        expect(attributionText.textContent).toContain("Terrain © Mapterhorn");
    });

    it("renders structured links and text tokens", () => {
        const { attributionText, controller } = makeController(baseMapConfigs);

        controller.update("bergfex", false);

        expect(attributionText.textContent).toContain("© Bergfex · Imagery · © OpenStreetMap contributors");
        expect(attributionText.querySelectorAll("a")).toHaveLength(2);
        expect(attributionText.innerHTML).not.toContain("&lt;a");
    });

    it("appends terrain attribution when terrain is active", () => {
        const { attributionText, controller } = makeController(baseMapConfigs);

        controller.update("bergfex", true);

        expect(attributionText.textContent).toContain("Hillshade © basemap.at");
        expect(attributionText.textContent).toContain("Terrain © Mapterhorn");
    });

    it("replaces the previous attribution when the active layer changes", () => {
        const { attributionText, controller } = makeController({
            bergfex: baseMapConfigs.bergfex,
            osm: {
                attribution: [
                    { type: "link", label: "OpenStreetMap contributors", href: "https://example.com/osm", prefix: "© " }
                ]
            }
        });

        controller.update("bergfex", false);
        controller.update("osm", false);

        expect(attributionText.textContent).toBe("© OpenStreetMap contributors");
        expect(attributionText.querySelectorAll("a")).toHaveLength(1);
    });
});
