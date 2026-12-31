import { defineConfig, loadEnv } from "vite";
import { offlineShellPlugin } from "./scripts/offline-shell-plugin.js";

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "VITE_");

    return {
        root: "src",
        envDir: ".",
        base: "./",
        plugins: [offlineShellPlugin()],
        define: {
            "import.meta.env.VITE_THUNDERFOREST_API_KEY": JSON.stringify(env.VITE_THUNDERFOREST_API_KEY ?? ""),
            "import.meta.env.VITE_OPENROUTESERVICE_API_KEY": JSON.stringify(env.VITE_OPENROUTESERVICE_API_KEY ?? "")
        },
        optimizeDeps: {
            exclude: ["maplibre-gl"]
        },
        build: {
            outDir: "../dist",
            emptyOutDir: true,
            rollupOptions: {
                input: {
                    main: new URL("./src/index.html", import.meta.url).pathname,
                    impressum: new URL("./src/impressum.html", import.meta.url).pathname,
                    settings: new URL("./src/settings.html", import.meta.url).pathname
                }
            }
        }
    };
});
