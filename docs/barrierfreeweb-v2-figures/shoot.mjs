// Scans each example page with the scanner's own probes, stops if the fault it was drawn to have is not found,
// then pictures it with that element outlined. Run from backend/ after npm run build: node ../docs/barrierfreeweb-v2-figures/shoot.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { renderAndScan } from "../../backend/dist/services/render/renderPage.js";
import { axeToFindings } from "../../backend/dist/services/merge/mergeFindings.js";
import { evaluateKeyboardNav } from "../../backend/dist/services/keyboard/analyzeKeyboard.js";
import { evaluateComponents } from "../../backend/dist/services/components/analyzeComponents.js";
import { evaluateControlContrast } from "../../backend/dist/services/contrast/analyzeControlContrast.js";

const need = createRequire(path.resolve("package.json"));
const { chromium } = need("playwright");
const sharp = need("sharp");
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../../backend/public/barrierfreeweb-v2/figures");
const FIGURES = [
  { name: "contrast", rule: "color-contrast", mark: ".price", width: 900 },
  { name: "focus", rule: "keyboard-focus-order", mark: "", width: 760 },
  { name: "mouse", rule: "keyboard-mouse-only", mark: ".on", width: 760 },
  { name: "edges", rule: "control-faint-boundary", mark: "#name", width: 760 },
  { name: "link", rule: "link-name", mark: ".i a", width: 900 },
  { name: "alt", rule: "image-alt", mark: "img", width: 820 },
];

await Promise.all(FIGURES.map(async (f) => {
  const url = "file://" + path.join(here, f.name + ".html");
  const r = await renderAndScan(url, undefined, 90_000);
  const found = [
    ...axeToFindings(r.axe),
    ...evaluateKeyboardNav(r.keyboardNav),
    ...evaluateComponents(r.domSignals),
    ...evaluateControlContrast(r.controlBoundaries),
  ];
  console.log(f.name, found.map((x) => x.ruleId + " " + (x.selector ?? "")).join(" | "));
  const hit = found.find((x) => x.ruleId === f.rule);
  if (!hit) { console.log("MISSING", f.rule); process.exitCode = 1; return; }
  console.log("   ", hit.description.slice(0, 300));
}));

const browser = await chromium.launch();
for (const f of FIGURES) {
  const page = await browser.newPage({ viewport: { width: f.width, height: 600 }, deviceScaleFactor: 2 });
  await page.goto("file://" + path.join(here, f.name + ".html"));
  await page.evaluate(async (mark) => {
    await document.fonts.ready;
    const red = "#c8321f";
    const add = (css, text = "") => {
      const d = document.createElement("div");
      d.style.cssText = "position:absolute;z-index:9;" + css;
      d.textContent = text;
      document.body.append(d);
    };
    document.body.style.position = "relative";
    if (mark) {
      const b = document.querySelector(mark).getBoundingClientRect();
      const inset = mark === "img" ? -8 : 8;
      const r = document.createRange();
      r.selectNodeContents(document.querySelector(mark));
      const t = mark === ".price" ? r.getBoundingClientRect() : b;
      add(`left:${t.left - inset}px;top:${t.top - inset}px;width:${t.width + 2 * inset}px;height:${t.height + 2 * inset}px;border:4px solid ${red}`);
      return;
    }
    // The order the Tab key takes through the fields, as numbers joined by a line.
    const stops = tabOrder.map((id) => document.getElementById(id))
      .map((e) => { const b = e.getBoundingClientRect(); return [b.right - 34, b.top + b.height / 2]; });
    const svg = `<svg width="${innerWidth}" height="${document.body.scrollHeight}" style="position:absolute;left:0;top:0;z-index:8"><polyline points="${stops.map((p) => p.join()).join(" ")}" fill="none" stroke="${red}" stroke-width="4"/></svg>`;
    document.body.insertAdjacentHTML("beforeend", svg);
    stops.forEach(([x, y], i) => add(`left:${x - 19}px;top:${y - 19}px;width:38px;height:38px;border-radius:50%;background:${red};color:#fff;font:500 21px/38px Rob;text-align:center`, String(i + 1)));
  }, f.mark);
  const png = await page.locator("html").screenshot();
  const info = await sharp(png).webp({ quality: 84 }).toFile(path.join(out, f.name + ".webp"));
  console.log(f.name, info.width, info.height, info.size);
  await page.close();
}
await browser.close();
process.exit();
