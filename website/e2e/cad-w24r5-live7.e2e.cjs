// Vlna 24, kolo 5 (K13) – živý odkaz L9: odebrání jednoho z více lidí na TÉŽE pozvánce, skutečný Supabase Realtime,
// tři prohlížeče + čtvrtý pozdě příchozí:
//   A  Jana – zakladatelka, B  Petr a C  Eva – oba přišli týmž odkazem k úpravám, D  Karel – přijde až po odebrání.
//   Jana odebere Evu → nová epocha klíčů; Petr zůstane připojený BEZ nového odkazu (klíče mu přijdou zabalené na jeho
//   klíč identity, ECDH), dostane náhradní odkaz (nový kód + QR, panel to řekne výslovně) a dál zapisuje; Eva skončí
//   s místní kopií a starým kódem se znovu nepřipojí; u Jany v pozvánkách „Nová – místo pozvánky, kterou měl(a) Eva“
//   + vysvětlení, stará pozvánka „neplatí – odebrán(a) Eva“; Karel se připojí NOVOU pozvánkou a vidí aktuální stav.
// Spuštění: E2E_BASE=http://localhost:3796 node e2e/cad-w24r5-live7.e2e.cjs <složka>
const { chromium } = require('playwright');
const { mistniSit } = require('./lib/mistni-sit.cjs'); // nic neodejde z tohoto počítače, živé sdílení jen v paměti zkoušky
const fs = require('fs');

const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = (process.env.E2E_BASE || 'http://localhost:3796').replace(/\/$/, '');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DOC = {
  app: 'mnastrojarna-cad', version: 2, name: 'Odebrání', material: 'ocel',
  features: [
    { id: 'b1', name: 'Kvádr 1', type: 'box', size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: 'new' },
    { id: 'b2', name: 'Kvádr 2', type: 'box', size: [10, 10, 10], position: [60, 0, 0], centered: false, mode: 'new' },
  ],
};

async function openCad(ctx, url) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForFunction(() => !!window.mcad && !!window.mcadLive && !document.body.innerText.includes('Načítám jádro'), null, { timeout: 300000 });
  const cont = p.getByText('Pokračovat v práci');
  if (await cont.isVisible({ timeout: 1500 }).catch(() => false)) await cont.click();
  return { p, errs };
}
/** připojení odkazem: vrátí stránku; `want` = 'live' (čeká na stav relace) | 'any' (jen odešle jméno) */
async function join(ctx, url, name, want = 'live') {
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.locator('[data-live-join] input').first().waitFor({ timeout: 300000 });
  await p.locator('[data-live-join] input').first().fill(name);
  await p.locator('[data-live-join] input').first().press('Enter');
  if (want === 'live') await p.waitForFunction(() => { try { return window.mcadLive?.status() === 'live' && window.mcad.getDocument().features.length === 2; } catch { return false; } }, null, { timeout: 120000 });
  return { p, errs };
}
const run = (p, t) => p.evaluate((t) => window.mcad.run(t).then((x) => String(x)), t);
const idle = (p) => p.waitForFunction(() => !window.mcad.progress(), null, { timeout: 90000 }).catch(() => {});
const waitSize = (p, id, k, v, timeout = 20000) =>
  p.waitForFunction(([id, k, v]) => { try { return window.mcad.getDocument().features.find((f) => f.id === id)?.size?.[k] === v; } catch { return false; } }, [id, k, v], { timeout, polling: 30 }).then(() => true).catch(() => false);
const codeOf = (url) => (url.split('#')[1] || '').trim();

(async () => {
  const b = mistniSit(await chromium.launch({ args: GL }));
  // ── A: zakladatelka ──
  const ctxA = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: A, errs: errA } = await openCad(ctxA, BASE + '/cad');
  await A.evaluate(() => localStorage.setItem('mn-cad-live-name', 'Jana'));
  await A.evaluate((d) => window.mcad.run(JSON.stringify(d)), DOC);
  await A.waitForFunction(() => window.mcad.getDocument().features.length === 2, null, { timeout: 60000 });
  await idle(A);
  await A.locator('[data-share-cta]').first().click();
  await A.locator('[data-share-live]').click();
  await A.locator('[data-live-invite="edit"] [data-live-url]').waitFor({ timeout: 30000 });
  const oldUrl = await A.locator('[data-live-invite="edit"] [data-live-url]').inputValue();
  await A.keyboard.press('Escape').catch(() => {});
  if (await A.locator('[data-live-pop="invite"]').isVisible().catch(() => false)) await A.locator('[data-live-btn="invite"]').click();
  ok(await A.evaluate(() => window.mcadLive.status() === 'live'), `A: živá relace, pozvánka k úpravám ${oldUrl}`);

  // ── B (Petr) a C (Eva) – týž odkaz ──
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const { p: B, errs: errB } = await join(ctxB, oldUrl, 'Petr');
  const ctxC = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const { p: C, errs: errC } = await join(ctxC, oldUrl, 'Eva');
  await A.waitForFunction(() => window.mcadLive.peers().length === 3, null, { timeout: 30000 });
  const invB = await A.evaluate(() => window.mcadLive.peers().filter((p) => !p.me).map((p) => p.name).sort().join(','));
  ok(invB === 'Eva,Petr' && (await B.evaluate(() => window.mcadLive.myCode())) === (await C.evaluate(() => window.mcadLive.myCode())), 'Petr i Eva připojeni TÝMŽ odkazem (stejný kód pozvánky)');
  const ep0 = await A.evaluate(() => window.mcadLive.stats().epoch);
  const epB0 = await B.evaluate(() => window.mcadLive.stats().epoch);
  // Petr dostane hlášení o náhradě – zachytí se pozorovatelem
  await B.evaluate(() => {
    window.__flash = '';
    window.__toasts = [];
    const mo = new MutationObserver(() => {
      for (const el of document.querySelectorAll('div.absolute.bottom-14')) { const t = (el.textContent || '').trim(); if (t && !window.__toasts.includes(t)) window.__toasts.push(t); }
      const t = document.body.innerText;
      if (!window.__flash && /zůstáváte připojeni/.test(t)) window.__flash = t.split('\n').find((l) => /zůstáváte připojeni/.test(l)) || 'ano';
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  // Petrovo spojení nesmí skončit – zaznamená se každý stav relace
  await B.evaluate(() => { window.__st = []; const t = setInterval(() => { const s = window.mcadLive.status(); if (window.__st[window.__st.length - 1] !== s) window.__st.push(s); }, 50); window.__stT = t; });

  // ── Jana odebere Evu ──
  if (!(await A.locator('[data-live-pop="peers"]').isVisible().catch(() => false))) await A.locator('[data-live-btn="peers"]').click();
  await A.locator('[data-live-remove="Eva"]').click();
  const tRm = Date.now();
  await A.locator('[data-live-remove-yes="Eva"]').click();
  const cEnd = await C.waitForFunction(() => window.mcadLive.status() === 'ended', null, { timeout: 20000 }).then(() => true).catch(() => false);
  ok(cEnd && (await C.evaluate(() => window.mcad.getDocument().features.length)) === 2, `L9: Eva odpojena (${Date.now() - tRm} ms), dokument jí zůstal jako místní kopie`);
  ok(await A.waitForFunction(() => window.mcadLive.peers().length === 2, null, { timeout: 15000 }).then(() => true).catch(() => false), 'L9: Eva zmizela z účastníků, Petr zůstal');
  const epOk = await B.waitForFunction((e) => window.mcadLive.stats().epoch > e, epB0, { timeout: 20000 }).then(() => true).catch(() => false);
  const [ep1, epB1] = [await A.evaluate(() => window.mcadLive.stats().epoch), await B.evaluate(() => window.mcadLive.stats().epoch)];
  ok(epOk && ep1 > ep0 && epB1 === ep1, `L9: nová epocha klíčů (${ep0} → ${ep1}), Petr ji má (${epB1}) – bez nového odkazu`);
  const stB = await B.evaluate(() => { clearInterval(window.__stT); return window.__st; });
  ok(stB.every((s) => s === 'live'), `L9: Petr byl celou dobu připojený (stavy relace: ${stB.join(' → ')})`);

  // ── panel Jany: nová pozvánka + vysvětlení ──
  await A.locator('[data-live-pop="invite"]').waitFor({ timeout: 10000 }).catch(() => {});
  const newBadge = A.locator('[data-live-invite-new="Eva"]');
  const badgeOk = await newBadge.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  const badgeTxt = badgeOk ? await newBadge.innerText() : '';
  ok(badgeOk && /Eva/.test(badgeTxt), `L9: u Jany se po odebrání otevřou Pozvánky – „${badgeTxt.trim()}“`);
  const note = await A.locator('[data-live-invite-replaced-note]').innerText().catch(() => '');
  ok(/nový kód i QR/.test(note), `L9: vysvětlení „${note.trim().slice(0, 120)}…“`);
  const newRow = A.locator('[data-live-invite="edit"]', { has: A.locator('[data-live-invite-new="Eva"]') });
  const newUrl = await newRow.locator('[data-live-url]').inputValue().catch(() => '');
  ok(!!newUrl && codeOf(newUrl) !== codeOf(oldUrl), `L9: náhradní pozvánka má nový kód (${codeOf(oldUrl)} → ${codeOf(newUrl)})`);
  const qrOk = (await newRow.locator('svg, canvas, img').count()) > 0;
  ok(qrOk, 'L9: u náhradní pozvánky je QR kód');
  const why = await A.locator('[data-live-revoked-why="removed"]').count();
  const whyTxt = why ? await A.locator('[data-live-revoked-why="removed"]').first().textContent() : '';
  ok(why === 1 && /odebrán\(a\) Eva/.test(whyTxt), `L9: stará pozvánka v „Neplatné pozvánky“: „${(whyTxt || '').trim()}“`);
  await A.screenshot({ path: S + 'l9-owner-invites.png' });

  // ── Petr: nový odkaz v panelu + hlášení ──
  const myB = await B.waitForFunction((old) => { const c = window.mcadLive.myCode(); return c && c !== old ? c : null; }, codeOf(oldUrl), { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
  ok(myB === codeOf(newUrl), `L9: Petrův odkaz se změnil na náhradní (${myB})`);
  // panel Pozvat se Petrovi otevře sám s vysvětlením (hlášení dole je navíc – může ho přebít jiné hlášení téže chvíle)
  const autoOpen = await B.locator('[data-live-pop="invite"] [data-live-invite-renewed]').waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  ok(autoOpen, 'L9: Petrovi se sám otevře panel Pozvat s vysvětlením o novém odkazu');
  const fl = await B.waitForFunction(() => window.__flash, null, { timeout: 3000 }).then((h) => h.jsonValue()).catch(() => '');
  console.log(`# hlášení u Petra: ${fl ? '„' + String(fl).slice(0, 140) + '…“' : '(přebito)'}; všechna hlášení: ${JSON.stringify(await B.evaluate(() => window.__toasts))}`);
  if (!(await B.locator('[data-live-pop="invite"]').isVisible().catch(() => false))) await B.locator('[data-live-btn="invite"]').click();
  const renewed = await B.locator('[data-live-invite-renewed]').innerText().catch(() => '');
  const bUrl = await B.locator('[data-live-url]').first().inputValue().catch(() => '');
  ok(/Odkaz se změnil/.test(renewed) && codeOf(bUrl) === codeOf(newUrl), `L9: Petr v panelu Pozvat: „${renewed.trim().slice(0, 90)}…“ + nový odkaz ${bUrl}`);
  ok((await B.locator('[data-live-pop="invite"] svg, [data-live-pop="invite"] canvas, [data-live-pop="invite"] img').count()) > 0, 'L9: u Petrova nového odkazu je QR');
  await B.screenshot({ path: S + 'l9-petr-renewed.png' });
  await B.locator('[data-live-btn="invite"]').click();

  // ── Petr dál zapisuje, Jana vidí; Jana zapíše, Petr vidí ──
  await idle(B);
  await run(B, 'upravit "Kvádr 1" size.0=33');
  ok(await waitSize(A, 'b1', 0, 33), 'L9: Petr po odebrání dál upravuje (Kvádr 1 X = 33 u Jany)');
  await idle(A);
  await run(A, 'upravit "Kvádr 2" size.1=12');
  ok(await waitSize(B, 'b2', 1, 12), 'L9: změna Jany dorazí Petrovi (Kvádr 2 Y = 12)');
  ok((await C.evaluate(() => window.mcad.getDocument().features.find((f) => f.id === 'b1').size[0])) === 40, 'L9: Eva (odebraná) změny po odebrání nedostává (u ní X = 40)');

  // ── Eva se starým odkazem znovu nepřipojí ──
  const { p: C2 } = await join(ctxC, oldUrl, 'Eva', 'any');
  const errEl = C2.locator('[data-live-join-error]');
  const rej = await errEl.waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
  const rejTxt = rej ? await errEl.innerText() : '';
  ok(rej && (await C2.evaluate(() => window.mcadLive.status())) !== 'live', `L9: Eva starým odkazem znovu nevstoupí – „${rejTxt.trim().slice(0, 140)}“`);
  await C2.screenshot({ path: S + 'l9-eva-rejected.png' });
  ok((await A.evaluate(() => window.mcadLive.peers().length)) === 2, 'L9: Eva mezi účastníky není');

  // ── Karel přijde pozdě NOVOU pozvánkou ──
  const ctxD = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const tD = Date.now();
  const { p: D, errs: errD } = await join(ctxD, newUrl, 'Karel');
  ok((await D.evaluate(() => window.mcadLive.role())) === 'edit', `L9: Karel se připojí náhradní pozvánkou k úpravám (${Date.now() - tD} ms)`);
  ok(await waitSize(D, 'b1', 0, 33) && (await waitSize(D, 'b2', 1, 12)), 'L9: Karel vidí aktuální stav (X = 33, Y = 12)');
  ok(await A.waitForFunction(() => window.mcadLive.peers().map((p) => p.name).sort().join(',') === 'Jana,Karel,Petr', null, { timeout: 15000 }).then(() => true).catch(() => false), 'L9: účastníci Jana, Petr, Karel');
  await idle(D);
  await run(D, 'upravit "Kvádr 2" size.2=7');
  ok((await waitSize(A, 'b2', 2, 7)) && (await waitSize(B, 'b2', 2, 7)), 'L9: změna Karla dorazí Janě i Petrovi');

  const errs = [...errA.map((e) => 'A: ' + e), ...errB.map((e) => 'B: ' + e), ...errC.map((e) => 'C: ' + e), ...errD.map((e) => 'D: ' + e)].filter((e) => !/ResizeObserver|AbortError/.test(e));
  ok(!errs.length, `bez chyb stránky ${errs.slice(0, 3).join(' | ')}`);
  await b.close();
})().catch((e) => {
  console.log('FAIL: výjimka ' + (e && e.stack ? e.stack : e));
  process.exitCode = 1;
  process.exit(1);
});
