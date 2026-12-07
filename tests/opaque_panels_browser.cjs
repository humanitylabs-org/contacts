// James, 28 Oct 2026 (contacts#14): a floating panel that carries text is never see-through. Nothing behind
// a sticky A–Z letter header or the person pane's sticky close button may show through it, in any skin,
// hosted in Wizard (transparent canvas) or opened on its own.
// Proof: paint each panel twice, once over loud text and once over nothing, and require identical pixels.
// "hosted" is what Wizard's app client hands an app: its TOKENS list set inline on <html> (wizard-ux
// web/core/app-client.js applyTheme) plus data-wz-hosted and .wz-hosted: transparent canvas, near-transparent
// surfaces and overlay, and no --wz-panel. Modelled on wizard-messenger tests/opaque_overlays_browser.cjs.
// Run: node tests/opaque_panels_browser.cjs   (env: PLAYWRIGHT_MODULE, PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const web = path.join(__dirname, '..', 'web');
const read = name => fs.readFileSync(path.join(web, name), 'utf8');
// The stylesheets in index.html's order; standalone.css's @import is inlined (setContent has no base URL).
const css = ['wizard-tokens.css', 'wizard-ui.css', 'standalone.css', 'styles.css']
  .map(n => n === 'standalone.css' ? read(n).replace(/@import url\("standalone-tokens\.css"\);/, read('standalone-tokens.css')) : read(n)).join('\n');

const HOSTED = {
  nebula: {canvas: 'transparent', base: '#05030c', chrome: 'rgba(12,8,26,.82)', overlay: 'rgba(28,19,58,.72)', surface: 'color-mix(in srgb, #f3efff 6%, transparent)',
    'surface-raised': 'color-mix(in srgb, #f3efff 10%, transparent)', text: '#f3efff', 'text-secondary': '#b9b0d8', 'text-muted': '#7d74a3', border: 'rgba(205,190,255,.24)',
    accent: '#b99bff', 'accent-soft': 'color-mix(in srgb, #b99bff 16%, transparent)', 'on-accent': '#05030c', 'reader-surface': 'transparent'},
  grove: {canvas: 'transparent', base: '#050b07', chrome: 'rgba(8,15,10,.84)', overlay: 'rgba(16,32,22,.78)', surface: 'color-mix(in srgb, #eef5e9 6%, transparent)',
    'surface-raised': 'color-mix(in srgb, #eef5e9 10%, transparent)', text: '#eef5e9', 'text-secondary': '#b5cbb9', 'text-muted': '#7f9a86', border: 'rgba(207,232,200,.26)',
    accent: '#e6c66b', 'accent-soft': 'color-mix(in srgb, #e6c66b 16%, transparent)', 'on-accent': '#050b07', 'reader-surface': 'transparent'},
  light: {canvas: 'transparent', base: '#faf8fd', chrome: 'rgba(250,248,253,.82)', overlay: 'rgba(236,232,246,.72)', surface: 'color-mix(in srgb, #1a1933 6%, transparent)',
    'surface-raised': 'color-mix(in srgb, #1a1933 10%, transparent)', text: '#1a1933', 'text-secondary': '#484560', 'text-muted': '#66617a', border: '#d4cfde',
    accent: '#6844aa', 'accent-soft': 'color-mix(in srgb, #6844aa 16%, transparent)', 'on-accent': '#ffffff', 'reader-surface': 'transparent'},
};
const loud = Array.from({length: 40}, (_, i) => `<p style="margin:0;white-space:nowrap;font:700 28px sans-serif;color:${i % 2 ? '#0c0' : '#f0f'}">BEHIND TEXT ${i} ${"W".repeat(60)}</p>`).join('');
const inline = tokens => Object.entries(tokens).map(([k, v]) => `--wz-${k}:${v}`).join(';');
const root = (mode, skin) => mode === 'hosted'
  ? `class="wz-hosted" data-wz-hosted="" data-skin="${skin}" data-color-scheme="${skin === 'light' ? 'light' : 'dark'}" style="${inline(HOSTED[skin])}"`
  : `data-skin="${skin}"`;
// The real markup app.js builds: a letter group in the list and the person pane with its close button.
const html = (mode, skin) => `<!doctype html><html lang="en" data-app="contacts" ${root(mode, skin)}><head><style>${css}</style></head>
<body><div class="ct-body has-pane" style="position:relative;height:520px">
<div id="behind" style="position:absolute;inset:0;overflow:hidden">${loud}</div>
<main class="wz-scroll" id="main"><div class="ct-list"><section class="ct-group"><h2 class="ct-letter">A</h2></section></div></main>
<div class="ct-pane" id="pane"><button type="button" class="wz-sheet-x ct-pane-x" aria-label="Close">×</button></div>
</div></body></html>`;
const regions = ['.ct-letter', '.ct-pane-x'];

(async () => {
  const launch = {headless: true, args: ['--no-sandbox']};
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) launch.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const browser = await chromium.launch(launch);
  const cases = [['hosted', 'nebula', 'dark'], ['hosted', 'grove', 'dark'], ['hosted', 'light', 'light'], ['standalone', 'nebula', 'dark'], ['standalone', 'nebula', 'light']];
  const failures = [];
  for (const [mode, skin, scheme] of cases) {
    const page = await browser.newPage({viewport: {width: 900, height: 520}, deviceScaleFactor: 1, colorScheme: scheme});
    await page.setContent(html(mode, skin));
    for (const sel of regions) {
      const b = await page.locator(sel).boundingBox(); assert(b && b.width > 20 && b.height > 10, `${sel} rendered`);
      // Inside the round close button's corners, so only the panel fill (and its own label) is compared.
      const clip = sel === '.ct-pane-x' ? {x: b.x + 9, y: b.y + 9, width: b.width - 18, height: b.height - 18} : {x: b.x + 2, y: b.y + 2, width: b.width - 4, height: b.height - 4};
      await page.evaluate(() => { document.getElementById('behind').style.visibility = 'visible'; });
      const over = await page.screenshot({clip});
      await page.evaluate(() => { document.getElementById('behind').style.visibility = 'hidden'; });
      const empty = await page.screenshot({clip});
      const bg = await page.locator(sel).evaluate(e => getComputedStyle(e).backgroundColor);
      const ok = over.equals(empty);
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${mode} ${skin} ${scheme} ${sel} background ${bg}`);
      if (!ok) failures.push(`${mode} ${skin} ${scheme} ${sel}: text behind shows through (background ${bg})`);
    }
    await page.close();
  }
  await browser.close();
  assert.deepEqual(failures, [], 'every floating text panel is opaque');
  console.log('opaque panels: all solid');
})().catch(e => { console.error(e.message || e); process.exit(1); });
