// MapLibre v6 loads its web worker from a separate file. Bundlers don't copy it,
// so we serve it from /public. Runs on postinstall.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("node_modules/maplibre-gl/package.json", "utf8"));
mkdirSync("public/maplibre", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", `public/maplibre/worker-${version}.mjs`);
console.log(`maplibre worker ${version} copied`);
