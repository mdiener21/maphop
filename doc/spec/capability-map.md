# Map style

The [existing map controls](product-spec.md#42-base-map-selection) have one switcher. All styles share selection, persistence, attribution and failure recovery.

| Module ID | Responsibility | Depends on |
| --- | --- | --- |
| [`base-map-switcher`](SPEC-base-map-switcher.md) | Keep all existing styles and add MtbMap, USGS Topo, SWISSIMAGE and BKG TopPlusOpen without new keys. Compare local previews, read regional coverage and select one active map. | Existing map controls |
