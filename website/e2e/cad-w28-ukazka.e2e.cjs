/** Ukázková sestava na úvodní stránce CADu: obrázek → 3D → části, rozložení, zavření; PC + telefon, cs/en/de. Snímky do E2E_OUT. */
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.E2E_BASE || "http://127.0.0.1:8942";
const OUT = process.env.E2E_OUT;
const PAGES = { cs: ["/online-cad", "Prohlédnout ve 3D", "Motor", "Celá motorka"], en: ["/en/online-cad", "View in 3D", "Engine", "Whole motorcycle"], de: ["/de/online-cad", "In 3D ansehen", "Motor", "Ganzes Motorrad"] };
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) bad++; };

async function run(browser, locale, phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, reducedMotion: "reduce" } : { viewport: { width: 1440, height: 950 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [], loads = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => r.url().endsWith(".glb") && loads.push(r.url()));
  const [url, start, engine, whole] = PAGES[locale];
  const id = `${locale}${phone ? " telefon" : " PC"}`;
  let res = await page.goto(BASE + url + ".html");
  if (!res.ok()) res = await page.goto(BASE + url + "/");
  const sec = page.locator("[data-cad-sample]");
  await sec.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  if (OUT) await sec.screenshot({ path: path.join(OUT, `${locale}-${phone ? "mobil" : "pc"}-obrazek.png`) });
  ok(!loads.length, `${id}: model se před kliknutím nestahuje`);
  const shot = async (n) => OUT && sec.screenshot({ path: path.join(OUT, `${locale}-${phone ? "mobil" : "pc"}-${n}.png`) });
  await sec.getByRole("button", { name: start }).click();
  await page.waitForSelector('[data-cad-sample="ready"]', { timeout: 60000 });
  // snímek obrazovky vypne napodobení dotyku (Chromium) – nápověda se ověřuje jen bez snímků
  if (!OUT) ok(/prst|finger/i.test(await sec.innerText()) === phone, `${id}: nápověda pro ${phone ? "prsty" : "myš"}`);
  await shot("celek");
  const full = (await sec.locator("canvas").screenshot()).toString("base64");
  const counts = await sec.locator("[aria-pressed] span").allTextContents();
  const sum = counts.reduce((a, c) => a + Number(c.replace(/\D/g, "")), 0);
  ok(sum === 656 && counts.length === 12 && counts.every((c) => /[1-9]/.test(c)), `${id}: 12 částí, dohromady ${sum} kusů`);
  await sec.getByRole("button", { name: new RegExp(`^${engine} ·`) }).click();
  await page.waitForTimeout(400);
  const one = (await sec.locator("canvas").screenshot()).toString("base64");
  ok(one !== full, `${id}: výběr motoru změní obraz`);
  await shot("motor");
  await sec.getByRole("button", { name: whole }).click();
  await sec.locator("input[type=range]").fill("70");
  await page.waitForTimeout(400);
  await shot("rozlozeno");
  ok((await sec.locator("canvas").screenshot()).toString("base64") !== full, `${id}: rozložení změní obraz`);
  await sec.locator("input[type=range]").fill("0");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, `${id}: stránka nepřetéká do šířky (${wide})`);
  await sec.locator("button").filter({ hasText: "×" }).click();
  await page.waitForSelector('[data-cad-sample="poster"]');
  ok(!(await sec.locator("canvas").count()), `${id}: zavření uklidí 3D`);
  await sec.getByRole("button", { name: start }).click();
  await page.waitForSelector('[data-cad-sample="ready"]', { timeout: 60000 });
  ok(true, `${id}: jde znovu otevřít`);
  ok(!errors.length, `${id}: bez chyb stránky ${errors.join(" | ")}`);
  await ctx.close();
}
/** nedostupný model → srozumitelná hláška a možnost zkusit znovu */
async function failure(browser) {
  const page = await browser.newPage();
  await page.route("**/motorka.glb", (r) => r.abort());
  let res = await page.goto(BASE + PAGES.cs[0] + ".html");
  if (!res.ok()) await page.goto(BASE + PAGES.cs[0] + "/");
  await page.getByRole("button", { name: PAGES.cs[1] }).click();
  await page.waitForSelector('[data-cad-sample="failed"]');
  ok(await page.getByRole("alert").first().isVisible(), "chyba načtení: hláška");
  await page.unroute("**/motorka.glb");
  await page.getByRole("button", { name: PAGES.cs[1] }).click();
  await page.waitForSelector('[data-cad-sample="ready"]', { timeout: 60000 });
  ok(true, "chyba načtení: druhý pokus projde");
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    await run(browser, "cs", false);
    await run(browser, "cs", true);
    await run(browser, "en", false);
    await run(browser, "de", true);
    await failure(browser);
  } finally {
    await browser.close();
  }
  console.log(bad ? `✗ ${bad} chyb` : "✓ vše prošlo");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
