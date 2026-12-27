import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

await mkdir(path.join(root, "app/static/vendor"), { recursive: true });

await Promise.all([
  copyFile("node_modules/htmx.org/dist/htmx.min.js", "app/static/vendor/htmx.min.js"),
  copyFile("node_modules/alpinejs/dist/cdn.min.js", "app/static/vendor/alpine.min.js"),
  copyFile("node_modules/basecoat-css/dist/js/basecoat.min.js", "app/static/vendor/basecoat.min.js"),
  copyFile("node_modules/basecoat-css/dist/js/drawer.min.js", "app/static/vendor/drawer.min.js"),
]);
