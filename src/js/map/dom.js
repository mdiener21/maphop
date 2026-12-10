export function getMapPageDom() {
    const locationSectionToggle = document.getElementById("locationSectionToggle");
    const favoritesSectionToggle = document.getElementById("favoritesSectionToggle");
    const routingSectionToggle = document.getElementById("routingSectionToggle");
    const mapsSectionToggle = document.getElementById("mapsSectionToggle");

    return {
        statusElement: document.getElementById("status"),
        menuShell: document.getElementById("menuShell"),
        layerMenuButton: document.getElementById("layerMenuButton"),
        menuCloseButton: document.getElementById("menuCloseButton"),
        layerMenu: document.getElementById("layerMenu"),
        placeSearch: {
            form: document.getElementById("placeSearchForm"),
            input: document.getElementById("placeSearchInput"),
            clearButton: document.getElementById("placeSearchClearButton"),
            status: document.getElementById("placeSearchStatus"),
            results: document.getElementById("placeSearchResults")
        },
        nearbyPlaces: {
            root: document.getElementById("nearbyPlaces"),
            status: document.getElementById("nearbyPlacesStatus"),
            results: document.getElementById("nearbyPlacesResults"),
            closeButton: document.getElementById("nearbyPlacesCloseButton"),
            clearButton: document.getElementById("nearbyPlacesClearButton"),
            routeFromButton: document.getElementById("nearbyRouteFromButton"),
            routeToButton: document.getElementById("nearbyRouteToButton")
        },
        locateButton: document.getElementById("locateButton"),
        mapLocationToggleButton: document.getElementById("mapLocationToggleButton"),
        locationToggleLabel: document.getElementById("locationToggleLabel"),
        saveFavoriteButton: document.getElementById("saveFavoriteButton"),
        routingPanel: {
            root: document.getElementById("routingPanel"),
            closeButton: document.getElementById("closeRoutingButton"),
            currentLocationButton: document.getElementById("routeCurrentLocationButton"),
            clearButton: document.getElementById("clearRouteButton"),
            addStopButton: document.getElementById("addRouteStopButton"),
            profile: document.getElementById("routeProfile"),
            startField: document.getElementById("routeStartButton"),
            destinationField: document.getElementById("routeDestinationButton"),
            pointsList: document.getElementById("routePointsList"),
            distance: document.getElementById("routeDistance"),
            duration: document.getElementById("routeDuration"),
            roundTrip: document.getElementById("routeRoundTrip"),
            status: document.getElementById("routeStatus")
        },
        hikingTimeGuide: {
            dialog: document.getElementById("hikingTimeGuide"),
            content: document.getElementById("hikingTimeGuideContent")
        },
        routeSummary: {
            root: document.getElementById("routeSummary"),
            profile: document.getElementById("routeSummaryProfile"),
            distance: document.getElementById("routeSummaryDistance"),
            duration: document.getElementById("routeSummaryDuration"),
            roundTrip: document.getElementById("routeSummaryRoundTrip"),
            elevation: document.getElementById("routeSummaryElevation"),
            closeButton: document.getElementById("routeSummaryCloseButton"),
            toggle: document.getElementById("routeSummaryToggle"),
            header: document.getElementById("routeSummaryHeader"),
            points: document.getElementById("routeSummaryPoints"),
            fitButton: document.getElementById("routeSummaryFitButton"),
            editButton: document.getElementById("routeSummaryEditButton"),
            clearButton: document.getElementById("routeSummaryClearButton")
        },
        favoriteSelectionOverlay: document.getElementById("favoriteSelectionOverlay"),
        cancelFavoriteSelectionButton: document.getElementById("cancelFavoriteSelectionButton"),
        confirmFavoriteSelectionButton: document.getElementById("confirmFavoriteSelectionButton"),
        favoriteNameModalBackdrop: document.getElementById("favoriteNameModalBackdrop"),
        favoriteNameForm: document.getElementById("favoriteNameForm"),
        favoriteNameInput: document.getElementById("favoriteNameInput"),
        cancelFavoriteNameButton: document.getElementById("cancelFavoriteNameButton"),
        confirmFavoriteNameButton: document.getElementById("confirmFavoriteNameButton"),
        showFavoritesOnMapButton: document.getElementById("showFavoritesOnMapButton"),
        showFavoritesOnMapLabel: document.getElementById("showFavoritesOnMapLabel"),
        favoritesList: document.getElementById("favoritesList"),
        favoritesEmpty: document.getElementById("favoritesEmpty"),
        locationSectionToggle,
        favoritesSectionToggle,
        routingSectionToggle,
        mapsSectionToggle,
        menuSectionToggleElements: [locationSectionToggle, favoritesSectionToggle, routingSectionToggle, mapsSectionToggle].filter(Boolean),
        appVersionElement: document.getElementById("appVersion"),
        layerOptionElements: Array.from(document.querySelectorAll(".layer-option")),
        sharedLocationBanner: document.getElementById("sharedLocationBanner"),
        addSharedToFavoritesButton: document.getElementById("addSharedToFavoritesButton"),
        dismissSharedLocationButton: document.getElementById("dismissSharedLocationButton"),
        installBanner: document.getElementById("installBanner"),
        installButton: document.getElementById("installButton"),
        installDismiss: document.getElementById("installDismiss"),
        menuInstallButton: document.getElementById("menuInstallButton"),
        menuInstallNote: document.getElementById("menuInstallNote"),
        iosBanner: document.getElementById("iosBanner"),
        iosDismiss: document.getElementById("iosDismiss"),
        reCenterButton: document.getElementById("reCenterButton"),
        compassButton: document.getElementById("compassButton"),
        compassNeedle: document.getElementById("compassNeedle"),
        terrainButton: document.getElementById("terrainButton"),
        terrainToggleLabel: document.getElementById("terrainToggleLabel"),
        attributionText: document.getElementById("attributionText")
    };
}
