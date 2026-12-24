import { terrainAttributionTokens } from "./base-map-registry.js";

function createAttributionNode(token) {
    if (token.type === "link") {
        const link = document.createElement("a");
        link.href = token.href;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = `${token.prefix || ""}${token.label}`;
        return link;
    }

    return document.createTextNode(token.value);
}

function appendTokens(container, tokens, retrievalYear) {
    tokens.forEach((token, index) => {
        if (index > 0) {
            container.append(document.createTextNode(token.separator ?? " · "));
        }

        container.append(token.type === "retrievalYear" ? retrievalYear : createAttributionNode(token));
    });
}

export function createAttributionController({ attributionText, baseMapConfigs }) {
    // Keep the last successful retrieval year across credit redraws and style changes.
    const bkgYear = document.createTextNode("");
    const bkgTiles = baseMapConfigs.topplusopen?.style.sources.basemap.tiles[0];

    function onSourceData({ source, tile }) {
        if (!bkgTiles || tile?.state !== "loaded" || source?.tiles?.[0] !== bkgTiles) return;
        const year = ` (${new Date().getFullYear()})`;
        if (bkgYear.data !== year) bkgYear.data = year;
    }

    function update(activeBaseLayerKey, terrainActive, searchPinVisible = false) {
        const config = baseMapConfigs[activeBaseLayerKey];
        attributionText.replaceChildren();
        appendTokens(attributionText, config.attribution, bkgYear);

        if (searchPinVisible) {
            attributionText.append(document.createTextNode(" · "));
            appendTokens(attributionText, [
                { type: "link", label: "openrouteservice", prefix: "Search by ", href: "https://openrouteservice.org/" },
                { type: "link", label: "OpenStreetMap contributors", prefix: "© ", href: "https://www.openstreetmap.org/copyright" }
            ]);
        }

        if (terrainActive) {
            attributionText.append(document.createTextNode(" · "));
            appendTokens(attributionText, terrainAttributionTokens);
        }
    }

    return {
        update,
        onSourceData
    };
}
