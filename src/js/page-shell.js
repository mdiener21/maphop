import { version } from "../../package.json";
import { registerScopedServiceWorker } from "./service-worker.js";

export function initializePageShell(pageTitle) {
    document.title = `${pageTitle} | Maphop`;

    document.querySelectorAll("[data-app-version]").forEach((element) => {
        element.textContent = `version ${version}`;
    });

    registerScopedServiceWorker();
}