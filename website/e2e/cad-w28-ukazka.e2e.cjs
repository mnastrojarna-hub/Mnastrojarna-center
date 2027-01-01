/** Ukázková sestava na úvodní stránce CADu: obrázek → 3D → části, rozložení, zavření; PC + telefon, cs/en/de. Snímky do E2E_OUT. */
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.E2E_BASE || "http://127.0.0.1:8942";
const OUT = process.env.E2E_OUT;
const PAGES = { cs: ["/online-cad", "Prohlédnout ve 3D", "Motor", "Celá motorka"], en: ["/en/online-cad", "View in 3D", "Engine", "Whole motorcycle"], de: ["/de/online-cad", "In 3D ansehen", "Motor", "Ganzes Motorrad"] };
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) bad++; };

/** počká, až se obraz proti `from` změní (bez grafické karty trvá snímek i sekundy); nový obraz, nebo null */
async function changed(canvas, from, limit = 30000) {
  for (const t = Date.now(); Date.now() - t < limit; await canvas.page().waitForTimeout(300)) {
    const now = (await canvas.screenshot()).toString("base64");
    if (now !== from) return now;
  }
  return null;
}

async function run(browser, locale, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, reducedMotion: "reduce" } : { viewport: { width: 1440, height: 950 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [], loads = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => r.url().endsWith(".glb") && loads.push(r.url()));
  const [url, start, engine, whole] = PAGES[locale];
  const id = `${locale}${phone ? " telefon" : " PC"}`;
  let res = await page.goto(BASE + url + (process.env.DEV ? "" : ".html"));
  if (!res.ok()) res = await page.goto(BASE + url + "/");
  const sec = page.locator('[data-sample-id="motorka"]');
  await sec.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  if (OUT) await sec.screenshot({ path: path.join(OUT, `${locale}-${phone ? "mobil" : "pc"}-obrazek.png`) });
  ok(!loads.length, `${id}: model se před kliknutím nestahuje`);
  const shot = async (n) => OUT && sec.screenshot({ path: path.join(OUT, `${locale}-${phone ? "mobil" : "pc"}-${n}.png`) });
  await sec.getByRole("button", { name: start }).click();
  await page.waitForSelector('[data-sample-id="motorka"][data-cad-sample="ready"]', { timeout: 60000 });
  // snímek obrazovky vypne napodobení dotyku (Chromium) – nápověda se ověřuje jen bez snímků
  if (!OUT) ok(/prst|finger/i.test(await sec.innerText()) === phone, `${id}: nápověda pro ${phone ? "prsty" : "myš"}`);
  await shot("celek");
  const full = (await sec.locator("canvas").screenshot()).toString("base64");
  const counts = await sec.locator("[aria-pressed] span").allTextContents();
  const sum = counts.reduce((a, c) => a + Number(c.replace(/\D/g, "")), 0);
  ok(sum === 415 && counts.length === 12 && counts.every((c) => /[1-9]/.test(c)), `${id}: 12 částí, dohromady ${sum} kusů`);
  await sec.getByRole("button", { name: new RegExp(`^${engine} ·`) }).click();
  await page.waitForTimeout(400);
  const one = await changed(sec.locator("canvas"), full);
  ok(!!one, `${id}: výběr motoru změní obraz`);
  await shot("motor");
  await sec.getByRole("button", { name: whole }).click();
  await sec.locator("input[type=range]").fill("70");
  await page.waitForTimeout(400);
  await shot("rozlozeno");
  ok(!!(await changed(sec.locator("canvas"), full)), `${id}: rozložení změní obraz`);
  await sec.locator("input[type=range]").fill("0");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, `${id}: stránka nepřetéká do šířky (${wide})`);
  await sec.locator("button").filter({ hasText: "×" }).click();
  await page.waitForSelector('[data-sample-id="motorka"][data-cad-sample="poster"]');
  ok(!(await sec.locator("canvas").count()), `${id}: zavření uklidí 3D`);
  await sec.getByRole("button", { name: start }).click();
  await page.waitForSelector('[data-sample-id="motorka"][data-cad-sample="ready"]', { timeout: 60000 });
  ok(true, `${id}: jde znovu otevřít`);
  ok(!errors.length, `${id}: bez chyb stránky ${errors.join(" | ")}`);
  await ctx.close();
}
const MOTOR = { cs: ["Vysokotlaký kompresor", "Celý motor", "Točit rotory"], en: ["High-pressure compressor", "Whole engine", "Spin rotors"], de: ["Hochdruckverdichter", "Ganzes Triebwerk", "Rotoren drehen"] };
/** proudový motor: řez, otáčení rotorů, výběr části */
async function motor(browser, locale, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, reducedMotion: "reduce" } : { viewport: { width: 1440, height: 950 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const [part, whole, spin] = MOTOR[locale], id = `motor ${locale}${phone ? " telefon" : " PC"}`;
  let res = await page.goto(BASE + PAGES[locale][0] + (process.env.DEV ? "" : ".html"));
  if (!res.ok()) await page.goto(BASE + PAGES[locale][0] + "/");
  await page.addStyleTag({ content: "header { visibility: hidden !important }" }); // plovoucí lišta by se na mobilu dostala do snímků
  const sec = page.locator('[data-sample-id="motor"]');
  await sec.scrollIntoViewIfNeeded();
  const t0 = Date.now();
  await sec.getByRole("button", { name: PAGES[locale][1] }).click();
  await page.waitForSelector('[data-sample-id="motor"][data-cad-sample="ready"]', { timeout: 60000 });
  console.log(`  ${id}: otevřeno za ${Date.now() - t0} ms`);
  const view = async (n) => {
    await page.waitForTimeout(700);
    if (OUT && n) await sec.screenshot({ path: path.join(OUT, `motor-${locale}-${phone ? "mobil" : "pc"}-${n}.png`) });
    return (await sec.locator("canvas").screenshot()).toString("base64");
  };
  const cut = sec.locator("[data-sample-cut]");
  const counts = await sec.locator("[aria-pressed] span").allTextContents();
  const sum = counts.reduce((a, c) => a + Number(c.replace(/\D/g, "")), 0);
  ok(sum === 3558 && counts.length === 11, `${id}: 11 částí, dohromady ${sum} kusů`);
  /** podíl bodů, které se mezi snímky liší */
  const apart = (x, y) => page.evaluate(async (pics) => {
    const [p, q] = await Promise.all(pics.map(async (d) => {
      const img = await createImageBitmap(await (await fetch("data:image/png;base64," + d)).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
      c.drawImage(img, 0, 0);
      return c.getImageData(0, 0, img.width, img.height).data;
    }));
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 6) n++;
    return n / (p.length / 4);
  }, [x, y]);
  const half = await view("rez");
  ok((await cut.inputValue()) === "50", `${id}: začíná řezem osou`);
  const idle = await apart(half, await view());
  ok(idle < 0.003, `${id}: v klidu stojí (změna ${(idle * 100).toFixed(2)} % bodů)`);
  await cut.fill("0");
  ok((await view("cely")) !== half || !!(await changed(sec.locator("canvas"), half)), `${id}: posun řezu změní obraz`);
  await cut.fill("50");
  // okraj snímku se smí lišit (stránka posunutá o zlomek bodu), model ne
  let share = 1;
  for (const t = Date.now(); share >= 0.003 && Date.now() - t < 30000;) share = await apart(half, await view());
  ok(share < 0.003, `${id}: návrat řezu vrátí stejný obraz (změna ${(share * 100).toFixed(2)} % bodů)`);
  await sec.getByRole("button", { name: new RegExp(`^${part} ·`) }).click();
  ok((await view("kompresor")) !== half || !!(await changed(sec.locator("canvas"), half)), `${id}: výběr části změní obraz`);
  await sec.getByRole("button", { name: whole }).click();
  await view();
  await sec.getByLabel(spin).check();
  const a = await view();
  ok(a !== (await view("toci")) || !!(await changed(sec.locator("canvas"), a)), `${id}: rotory se točí`);
  await sec.getByLabel(spin).uncheck();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, `${id}: stránka nepřetéká do šířky (${wide})`);
  ok(!errors.length, `${id}: bez chyb stránky ${errors.join(" | ")}`);
  await ctx.close();
}
/** nedostupný model → srozumitelná hláška a možnost zkusit znovu */
async function failure(browser) {
  const page = await browser.newPage();
  const sec = page.locator('[data-sample-id="motorka"]');
  await page.route("**/motorka.glb", (r) => r.abort());
  let res = await page.goto(BASE + PAGES.cs[0] + (process.env.DEV ? "" : ".html"));
  if (!res.ok()) await page.goto(BASE + PAGES.cs[0] + "/");
  await sec.scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  await sec.getByRole("button", { name: PAGES.cs[1] }).click();
  await page.waitForSelector('[data-sample-id="motorka"][data-cad-sample="failed"]');
  ok(await sec.getByRole("alert").first().isVisible(), "chyba načtení: hláška");
  await page.unroute("**/motorka.glb");
  await sec.getByRole("button", { name: PAGES.cs[1] }).click();
  await page.waitForSelector('[data-sample-id="motorka"][data-cad-sample="ready"]', { timeout: 60000 });
  ok(true, "chyba načtení: druhý pokus projde");
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    if (process.env.JEN !== "motor") for (const [l, phone] of [["cs", false], ["cs", true], ["en", false], ["de", true]]) await run(browser, l, phone);
    if (process.env.JEN !== "motorka") for (const [l, phone] of [["cs", false], ["en", true], ["de", false]]) await motor(browser, l, phone);
    await failure(browser);
  } finally {
    await browser.close();
  }
  console.log(bad ? `✗ ${bad} chyb` : "✓ vše prošlo");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
