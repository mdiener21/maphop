import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createBaseMapConfigs } from "../../src/js/map/base-map-registry.js";

describe("createBaseMapConfigs", () => {
    it("matches the gallery to the 11 built-in styles and two optional choices", () => {
        const page = new DOMParser().parseFromString(readFileSync("src/index.html", "utf8"), "text/html");
        const buttons = Array.from(page.querySelectorAll("#mapsSectionPanel [data-layer-key]"));
        const allMaps = createBaseMapConfigs("test");
        expect(Object.keys(createBaseMapConfigs(""))).toHaveLength(11);
        expect(buttons).toHaveLength(13);
        expect(buttons.map(button => button.dataset.layerKey).sort()).toEqual(Object.keys(allMaps).sort());
        for (const button of buttons) {
            const name = button.textContent.trim().replace(/\s+/g, " ");
            expect(name).toBe(allMaps[button.dataset.layerKey].label);
            expect(button.querySelector("img").getAttribute("src")).toBe(`./images/base-map-previews/${button.dataset.layerKey}.webp`);
        }
    });

    it.each([
        ["mtbmap", 18, "https://tile.mtbmap.cz/mtbmap_tiles/10/552/346.png"],
        ["usgs-topo", 16, "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/10/346/552"],
        ["swissimage", 20, "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/10/552/346.jpeg"],
        ["topplusopen", 18, "https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web/default/WEBMERCATOR/10/346/552.png"]
    ])("uses the correct tile order, zoom limit and allowed origin for %s", (key, maxzoom, expected) => {
        const { style } = createBaseMapConfigs("")[key];
        const source = style.sources.basemap;
        expect(source).toMatchObject({ type: "raster", tileSize: 256, maxzoom });
        expect(source.tiles[0].replace("{z}", 10).replace("{x}", 552).replace("{y}", 346)).toBe(expected);
        const html = readFileSync("src/index.html", "utf8");
        for (const rule of ["connect-src", "img-src"]) {
            const directive = html.match(new RegExp(rule + "[^;]+"))[0];
            expect(directive.split(/\s+/)).toContain(new URL(expected).origin);
        }
    });

    it("omits Thunderforest layers when no API key is provided", () => {
        const baseMapConfigs = createBaseMapConfigs("");

        expect(baseMapConfigs.outdoors).toBeUndefined();
        expect(baseMapConfigs.transport).toBeUndefined();
    });

    it("adds Thunderforest layers when an API key is provided", () => {
        const baseMapConfigs = createBaseMapConfigs("abc 123/+?");

        expect(baseMapConfigs.outdoors).toMatchObject({
            label: "Outdoors",
            attribution: [
                { type: "link", label: "Thunderforest", href: "https://www.thunderforest.com", prefix: "Maps © " },
                {
                    type: "link",
                    label: "OpenStreetMap contributors",
                    href: "https://www.openstreetmap.org/copyright",
                    prefix: "Data © "
                }
            ]
        });
        expect(baseMapConfigs.outdoors.style.sources.basemap.tiles).toEqual([
            "https://api.thunderforest.com/outdoors/{z}/{x}/{y}.png?apikey=abc%20123%2F%2B%3F"
        ]);
        expect(baseMapConfigs.transport).toMatchObject({
            label: "Transport",
            attribution: [
                { type: "link", label: "Thunderforest", href: "https://www.thunderforest.com", prefix: "Maps © " },
                {
                    type: "link",
                    label: "OpenStreetMap contributors",
                    href: "https://www.openstreetmap.org/copyright",
                    prefix: "Data © "
                }
            ]
        });
        expect(baseMapConfigs.transport.style.sources.basemap.tiles).toEqual([
            "https://api.thunderforest.com/transport/{z}/{x}/{y}.png?apikey=abc%20123%2F%2B%3F"
        ]);
    });
});
