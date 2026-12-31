import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

// Large and only shown in the map style gallery, so they stay out of the first download.
const previewImageDirectory = "images/base-map-previews/";
const assetsPlaceholder = "[/* __SHELL_ASSETS__ */]";
const versionPlaceholder = "__SHELL_VERSION__";

function isPreviewImage(output) {
    return output.originalFileNames?.some((name) => name.includes(previewImageDirectory)) ?? false;
}

// Vite copies src/public to the build unchanged and leaves it out of the bundle.
async function listPublicFiles(publicDir) {
    const entries = await readdir(publicDir, { recursive: true, withFileTypes: true });
    return entries
        .filter((entry) => entry.isFile() && entry.name !== "sw.js")
        .map((entry) => relative(publicDir, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

/** Fills the built sw.js with the files to cache on install and a version derived from their content. */
export function offlineShellPlugin() {
    let publicDir;

    return {
        name: "maphop-offline-shell",
        apply: "build",
        configResolved(config) {
            publicDir = config.publicDir;
        },
        async writeBundle({ dir }, bundle) {
            const bundledFiles = Object.values(bundle)
                .filter((output) => !isPreviewImage(output) && !output.fileName.endsWith(".map"))
                .map((output) => output.fileName);
            const fileNames = [...bundledFiles, ...await listPublicFiles(publicDir)].sort();
            const assets = await Promise.all(fileNames.map(async (fileName) => {
                const content = await readFile(join(dir, fileName));
                return {
                    // "/" is the start URL; sw.js maps "/index.html" to it.
                    url: fileName === "index.html" ? "/" : "/" + fileName,
                    integrity: "sha256-" + createHash("sha256").update(content).digest("base64")
                };
            }));

            const workerPath = join(dir, "sw.js");
            const source = await readFile(workerPath, "utf8");
            if (!source.includes(assetsPlaceholder) || !source.includes(versionPlaceholder)) {
                throw new Error("sw.js is missing its offline shell placeholders.");
            }

            const assetsJson = JSON.stringify(assets, null, 4);
            const version = createHash("sha256").update(source).update(assetsJson).digest("hex").slice(0, 16);
            await writeFile(workerPath, source
                .replace(assetsPlaceholder, () => assetsJson)
                .replace(versionPlaceholder, version));
        }
    };
}
