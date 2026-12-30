/** PO28-02: pouhé otevření se nepočítá, první nakreslený díl ano, a jen jednou. */
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE || process.env.BASE || "http://localhost:8944";
(async () => {
const b = await chromium.launch();
let bad = 0;
const ok = (c, t) => (console.log(`${c ? "✓" : "✗"} ${t}`), c || (bad++, process.exitCode = 1));
const p = await b.newPage();
const got = [];
await p.route("**/cad/report/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"id":"x"}' }));
await p.route("**/cad/pocitadlo/**", (r) => (got.push(r.request().postData()), r.fulfill({ status: 204 })));
await p.addInitScript(() => localStorage.setItem("mcad.report.url", "http://127.0.0.1:9/"));
await p.goto(`${BASE}/cad/`);
await p.waitForFunction(() => !!window.mcad, null, { timeout: 60_000 });
await p.waitForTimeout(3000);
ok(got.length === 0, "otevření stránky se nepočítá");
await p.evaluate(() => window.mcad.run("nový díl\nkvádr 20 20 5"));
await p.waitForTimeout(1500);
ok(got.length === 1 && got[0] === '{"kdo":"agent","cim":"prohlizec"}', `nakreslený díl se započítal: ${got.join(" ")}`);
await p.evaluate(() => window.mcad.run("díra 5 skrz v 0 0"));
await p.waitForTimeout(1000);
ok(got.length === 1, "podruhé týž den už ne");
// kdo jen otevře soubor a uloží ho v jiném formátu, nic nekreslí, ale CAD použil
const q = await (await b.newContext()).newPage();
const conv = [];
await q.route("**/cad/report/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"id":"x"}' }));
await q.route("**/cad/pocitadlo/**", (r) => (conv.push(r.request().postData()), r.fulfill({ status: 204 })));
await q.addInitScript(() => localStorage.setItem("mcad.report.url", "http://127.0.0.1:9/"));
await q.goto(`${BASE}/cad/`);
await q.waitForFunction(() => !!window.mcad, null, { timeout: 60_000 });
await q.waitForTimeout(1500);
const down = q.waitForEvent("download", { timeout: 60_000 });
await q.keyboard.press("Control+s");
await down;
await q.waitForTimeout(1000);
ok(conv.length === 1, `uložený soubor bez kreslení se započítal: ${conv.join(" ")}`);
// web: návštěva se počítá zvlášť a jen jednou za načtení stránky
const v = await (await b.newContext()).newPage();
const web = [];
await v.route("**/cad/pocitadlo/**", (r) => (web.push(r.request().postData()), r.fulfill({ status: 204 })));
await v.addInitScript(() => localStorage.setItem("mcad.pocitadlo.zkouska", "1"));
await v.goto(`${BASE}/`);
await v.waitForTimeout(4500);
ok(web.length === 1 && web[0] === '{"kdo":"navsteva","cim":"prohlizec"}', `návštěva webu zvlášť: ${web.join(" ")}`);
await b.close();
console.log(bad ? `CHYB ${bad}` : "HOTOVO");
})();
