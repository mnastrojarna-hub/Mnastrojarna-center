// Hlavní menu webu: Online CAD hned za logem a nic z hlavičky nepřečuhuje, od nejmenšího mobilu po široký monitor.
const { chromium } = require("playwright");
const BASE = process.env.BASE || process.env.E2E_BASE || "http://127.0.0.1:3000";
(async () => {
  const b = await chromium.launch();
  let bad = 0;
  const p = await (await b.newContext({ reducedMotion: "reduce" })).newPage();
  await p.route("**/cad/pocitadlo/**", (r) => r.fulfill({ status: 204 }));
  for (const lang of ["", "en/", "de/"]) {
    await p.goto(`${BASE}/${lang}`);
    await p.waitForLoadState("load");
    for (const w of [320, 360, 375, 390, 430, 640, 768, 820, 1024, 1279, 1280, 1366, 1440, 1920]) {
      await p.setViewportSize({ width: w, height: 800 });
      await p.waitForTimeout(700); // změna velikosti v hlavičce má přechod
      const chyby = await p.evaluate(() => {
        const vis = [...document.querySelectorAll("header .container a, header .container button")].slice(0).filter((e) => e.closest("header > .container") && e.getClientRects().length).map((e) => ({ t: (e.textContent.trim() || e.getAttribute("aria-label")), r: e.getBoundingClientRect() }));
        const out = vis.filter((v) => v.r.left < 0 || v.r.right > document.documentElement.clientWidth).map((v) => `mimo: ${v.t}`);
        vis.sort((a, c) => a.r.left - c.r.left);
        vis.forEach((v, i) => i && v.r.left < vis[i - 1].r.right - 1 && out.push(`překryv: ${vis[i - 1].t} × ${v.t}`));
        if (!/^Online.CAD$/.test(vis[1]?.t ?? "")) out.push(`za logem je ${vis[1]?.t}`);
        return out;
      });
      if (chyby.length) { bad++; console.log(`✗ ${lang || "cs/"} ${w}: ${chyby.join(", ")}`); }
    }
  }
  console.log(bad ? `CHYB ${bad}` : "✓ menu sedí ve všech šířkách a jazycích");
  await b.close();
  process.exit(bad ? 1 : 0);
})();
