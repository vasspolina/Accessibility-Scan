import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Library-mode build: bundles React itself (host pages can't be assumed to
// already have it) into a single self-contained IIFE. Styles are imported via
// Vite's `?inline` query and injected manually into the widget's Shadow DOM
// root at mount time (see utils/shadowMount.ts) rather than appended to
// document.head, so the bundle stays a single JS file with no separate CSS
// asset for the embedder to remember. `vite build --mode chat-app` (and `vite
// --mode chat-app` for the harness) swaps the stylesheet for
// styles/chat-app.css and writes widget-business-chat-app.js, for
// backend/public/demo-chat-app.html, the demo set as a chat app. The product
// bundle and global.css are untouched by it.
//
// `--mode sheet` does the same with styles/sheet.css and writes
// widget-business-sheet.js, for backend/public/demo-sheet.html, the scanner set
// as a plain sheet of type. It keeps the product's markup.
//
// `--mode studio` does the same with styles/studio.css and writes
// widget-business-studio.js, for backend/public/demo-studio.html, the scanner
// in the studio site's design. It keeps the product's markup.
//
// `--mode spark` writes widget-business-spark.js, for
// backend/public/demo-classic.html, the scanner laid out as a chat app.
// styles/spark.css takes global.css whole, for the type and the report's
// blocks, and lays the shell out again over it. It keeps the product's markup.
//
// `--mode rows` is the spark build (the same markup) with styles/rows.css,
// which takes spark.css whole and sets it in the rows studio site's look, for
// backend/public/demo-rows.html.
//
// `--mode grid` is the spark build too, with styles/grid.css: a light grey
// page, a tight grotesk, pill menus and rounded panels, for
// backend/public/demo-grid.html.
const THEMES: Record<string, { styles: string; file: string }> = {
  "chat-app": { styles: "src/styles/chat-app.css", file: "widget-business-chat-app.js" },
  sheet: { styles: "src/styles/sheet.css", file: "widget-business-sheet.js" },
  studio: { styles: "src/styles/studio.css", file: "widget-business-studio.js" },
  spark: { styles: "src/styles/spark.css", file: "widget-business-spark.js" },
  rows: { styles: "src/styles/rows.css", file: "widget-business-rows.js" },
  grid: { styles: "src/styles/grid.css", file: "widget-business-grid.js" },
};
function swapStyles(file: string): Plugin {
  const styles = path.resolve(__dirname, file);
  return {
    name: "swap-styles",
    enforce: "pre",
    resolveId(source) {
      return /styles\/global\.css\?inline$/.test(source) ? `${styles}?inline` : null;
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: THEMES[mode] ? [swapStyles(THEMES[mode].styles), react()] : [react()],
  server: {
    // widget/ already claims 5173 — distinct port so both dev servers can
    // run side by side.
    port: 5174,
  },
  // Vite's automatic process.env.NODE_ENV replacement doesn't reach the
  // bundled react-dom CJS internals in this lib-mode IIFE build, which left
  // a literal `process.env.NODE_ENV` reference in the output — throws
  // ReferenceError in the browser (no `process` global there) the instant
  // react-dom's module body evaluates, before any of our own code runs.
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    lib: {
      entry: path.resolve(__dirname, "src/index.tsx"),
      name: "A11yWidgetBusiness",
      formats: ["iife"],
      fileName: () => THEMES[mode]?.file ?? "widget-business.js",
    },
    // The demo build runs after the product build in the Docker image and
    // must not wipe dist/widget-business.js on its way.
    emptyOutDir: !THEMES[mode],
    rollupOptions: {
      output: {
        extend: true,
      },
    },
  },
}));
