import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Library-mode build: bundles React itself (host pages can't be assumed to
// already have it) into a single self-contained IIFE. Styles are imported
// via Vite's `?inline` query and injected manually into the widget's Shadow
// DOM root at mount time (see utils/shadowMount.ts) rather than appended to
// document.head, so the bundle stays a single JS file with no separate CSS
// asset for the embedder to remember.
// `vite build --mode chat-app` (and `vite --mode chat-app` for the harness) swaps
// the stylesheet for styles/chat-app.css and writes widget-business-chat-app.js,
// for backend/public/demo-chat-app.html (user's instruction, 26 Nov 2026: copy
// the demo, strip all CSS, design it as a chat app). The product bundle
// and global.css are untouched by it.
//
// `--mode sheet` does the same with styles/sheet.css and writes
// widget-business-sheet.js, for backend/public/demo-sheet.html (user's
// instruction, 5 Dec 2026: copy the scanner, strip the CSS, set it as a plain
// sheet of type). It keeps the product's markup.
//
// `--mode studio` does the same with styles/studio.css and writes
// widget-business-studio.js, for backend/public/demo-studio.html (user's
// instruction, 5 Dec 2026: strip all CSS and layout and design it like the
// studio site, barrierfreeweb-scan-full-bleed). It keeps the product's markup.
//
// `--mode spark` writes widget-business-spark.js, for
// backend/public/demo-spark.html (user's instruction, 7 Dec 2026: copy the
// demo, keep its content and typography but not its layout, and make it look
// and work like an AI assistant's chat app). styles/spark.css takes
// global.css whole, for the type and the report's blocks, and lays the shell
// out again over it. It keeps the product's markup.
const THEMES: Record<string, { styles: string; file: string }> = {
  "chat-app": { styles: "src/styles/chat-app.css", file: "widget-business-chat-app.js" },
  sheet: { styles: "src/styles/sheet.css", file: "widget-business-sheet.js" },
  studio: { styles: "src/styles/studio.css", file: "widget-business-studio.js" },
  spark: { styles: "src/styles/spark.css", file: "widget-business-spark.js" },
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
