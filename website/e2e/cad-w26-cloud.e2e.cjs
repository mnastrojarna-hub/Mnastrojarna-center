// Vlna 26 (C1): šifrovaná cloudová mezipaměť velké sestavy – klikáním jako člověk na PC i v okně telefonu, proti falešnému
// serveru na tomto počítači (e2e/lib/fake-cloud.cjs; pravidla skutečné databáze ověřuje supabase-cad/tests/cloud).
//   E2E_BASE=… node e2e/cad-w26-cloud.e2e.cjs   (E2E_WHO=PC|telefon, E2E_SHOTS=složka na obrázky)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startCad } = require('./w26vykon/start.cjs');
const { fakeCloud } = require('./lib/fake-cloud.cjs');

const BASE = (process.env.E2E_BASE || 'http://localhost:3100').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || '';
const PARTS = 110;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-cloud-'));
const file = path.join(tmp, 'TAJNY-NAZEV.step');
execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'gen-perf-asm.mjs'), '--parts', String(PARTS), '--out', file], { stdio: 'ignore', timeout: 300000 });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [who, view] of [['PC', { width: 1400, height: 900 }], ['telefon', { width: 390, height: 844 }]].filter((x) => !process.env.E2E_WHO || x[0] === process.env.E2E_WHO)) {
    const srv = await fakeCloud();
    const phone = view.width < 600;
    const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${who}-${n}.png`) }); };
    const session = async (cloud) => {
      const ctx = await b.newContext({ viewport: view, hasTouch: phone, isMobile: phone, locale: 'cs-CZ' });
      if (cloud !== null) await ctx.addInitScript((u) => { window.__mcadCloud = u; }, cloud ? srv.url : 'off');
      const p = await ctx.newPage();
      p.errs = [];
      p.on('pageerror', (e) => p.errs.push(e.message));
      return { ctx, p };
    };
    const menu = async (p, item) => {
      await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
      await p.getByText(item, { exact: true }).first().click();
    };
    const loaded = (p) => p.waitForFunction(() => /zobrazena za|se nepodařilo/.test(document.body.innerText), null, { timeout: 300000, polling: 100 });
    const open = async (p) => {
      const w = p.waitForEvent('filechooser', { timeout: 20000 });
      await menu(p, 'Otevřít / importovat…');
      await (await w).setFiles(file);
      await loaded(p);
    };
    const card = (p, k) => p.locator(`[data-cloud-card="${k}"]`);
    const settings = async (p) => {
      if (phone) await menu(p, 'Nastavení…');
      else await p.locator('button[title^="Nastavení (Ctrl+,)"]').click();
      await p.getByRole('button', { name: 'Soubory', exact: true }).click();
      await p.locator('[data-cloud-setting]').scrollIntoViewIfNeeded();
    };
    const hits = async (p) => (await p.evaluate(() => window.mcad.perf())).filter((e) => e.stage === 'ui.cloud.hits').reduce((s, e) => s + (e.hits ?? e.info?.hits ?? e.data?.hits ?? 0), 0);
    try {
      // ── server funkci nemá: jen „tento počítač“ ──
      let { ctx, p } = await session(false);
      await startCad(p, BASE);
      await open(p);
      await card(p, 'ask').waitFor({ timeout: 30000 });
      ok((await card(p, 'ask').getByText('do cloudu').count()) === 0 && (await p.getByRole('button', { name: 'Ano, do tohoto počítače' }).isVisible()), `${who}: bez cloudu na serveru se nabízí jen tento počítač`);
      await shot(p, '1-dotaz-bez-cloudu');
      // otázka neblokuje: nabídka jde otevřít i s ní
      await p.getByRole('button', { name: 'Soubor', exact: true }).first().click();
      ok(await p.getByText('Rychlé znovuotevření sestavy…').isVisible(), `${who}: s otázkou na obrazovce jde dál pracovat`);
      await p.keyboard.press('Escape');
      await ctx.close();

      // ── výchozí nastavení webu: cloud se nabídne, ale před odpovědí ani po „Ne“ na server nic neodejde ──
      ({ ctx, p } = await session(null));
      const asked = [];
      await ctx.route(/supabase\.co/, (r) => { asked.push(r.request().url()); return r.abort(); });
      await startCad(p, BASE);
      await open(p);
      await card(p, 'ask').waitFor({ timeout: 30000 });
      ok((await card(p, 'ask').getByText(/cloudu/).count()) > 0, `${who}: výchozí web nabízí uložení do cloudu`);
      await shot(p, '1-dotaz-vychozi');
      await card(p, 'ask').getByRole('button', { name: 'Zavřít' }).click();
      await p.waitForTimeout(1500);
      const sent = asked.filter((u) => /cad_cloud|cad-cloud/.test(u));
      ok(!sent.length, `${who}: bez souhlasu na cloud nic neodešlo${sent.length ? ` – ${sent[0]}` : ''}`);
      await ctx.close();

      // ── odmítnutí: nic neodejde ──
      ({ ctx, p } = await session(true));
      await startCad(p, BASE);
      await open(p);
      await card(p, 'ask').waitFor({ timeout: 30000 });
      await p.waitForTimeout(1500);
      ok(srv.log.length === 0, `${who}: před odpovědí se nic neodeslalo`);
      await shot(p, '2-dotaz');
      const box = await card(p, 'ask').boundingBox();
      ok(box.x >= 0 && box.x + box.width <= view.width, `${who}: otázka se vejde do okna`);
      await card(p, 'ask').getByRole('button', { name: 'Ne', exact: true }).click();
      await p.waitForTimeout(500);
      ok(srv.log.length === 0 && (await p.locator('[data-cloud-card]').count()) === 0, `${who}: Ne = nic se neodeslalo a otázka zmizela`);

      // ── strop: pravdivá hláška, sestava jen v počítači ──
      srv.st.maxTotal = 100;
      await menu(p, 'Rychlé znovuotevření sestavy…');
      await p.getByRole('button', { name: 'Ano, do cloudu' }).click();
      await card(p, 'fail').waitFor({ timeout: 60000 });
      const full = await card(p, 'fail').innerText();
      ok(/je teď plné/.test(full) && /jen v tomto počítači/.test(full) && srv.stored() === 0, `${who}: plný cloud („${full.trim()}“)`);
      await shot(p, '3-plno');
      srv.st.maxTotal = 500 * 1048576;

      // ── uložení, odkaz, QR ──
      await menu(p, 'Rychlé znovuotevření sestavy…');
      await p.getByRole('button', { name: 'Ano, do cloudu' }).click();
      await card(p, 'done').waitFor({ timeout: 60000 });
      ok(srv.stored() > 0, `${who}: uloženo („${(await card(p, 'done').locator('p').first().innerText()).trim()}“)`);
      const raw = Buffer.concat(srv.seen).toString('latin1');
      ok(!/TAJNY/.test(raw), `${who}: na server nešel název souboru`);
      await shot(p, '4-ulozeno');
      await p.getByRole('button', { name: 'Otevřít na jiném zařízení…' }).click();
      const url = await p.locator('[data-cloud-link] input').inputValue();
      const key = url.split('.').pop();
      ok(/\/cad\/?#c=/.test(url) && (await p.locator('[data-cloud-link] canvas').isVisible()), `${who}: odkaz s klíčem za # a QR kód`);
      ok(!raw.includes(key), `${who}: klíč server nedostal`);
      await shot(p, '5-odkaz');
      await p.keyboard.press('Escape');

      // ── nová verze programu: cloudový záznam neplatí, sestava je i v počítači → znovu se neptá ──
      const mine = await p.evaluate(() => { const k = 'mn-cad-cloud-v1'; const v = localStorage.getItem(k); const j = JSON.parse(v); j.sets.forEach((x) => (x.app = '0.1.0-00000000')); localStorage.setItem(k, JSON.stringify(j)); return v; });
      await startCad(p, BASE);
      await open(p);
      await p.waitForTimeout(7000);
      ok((await p.locator('[data-cloud-card]').count()) === 0, `${who}: po nové verzi programu se na uloženou sestavu znovu neptá`);
      await p.evaluate((v) => localStorage.setItem('mn-cad-cloud-v1', v), mine);

      // ── druhé otevření téhož souboru z cloudu (místní kopie vypnutá) ──
      await settings(p);
      ok((await p.locator('[data-cloud-sets]').getAttribute('data-cloud-sets')) === '1', `${who}: Nastavení ukazuje uloženou sestavu`);
      await shot(p, '6-nastaveni');
      await p.locator('[data-lite-cache]').uncheck();
      await p.keyboard.press('Escape');
      await startCad(p, BASE);
      await open(p);
      ok((await hits(p)) >= PARTS * 0.9, `${who}: druhé otevření vzalo díly z cloudu (${await hits(p)})`);
      await p.waitForTimeout(6000);
      ok((await p.locator('[data-cloud-card]').count()) === 0, `${who}: u uložené sestavy se znovu neptá`);
      ok(!p.errs.length, `${who}: bez chyb stránky ${p.errs.slice(0, 2).join(' | ')}`);

      // ── jiné zařízení: odkaz ──
      const other = await session(true);
      const q = other.p;
      await q.goto(url.replace(/^https?:\/\/[^/]+/, BASE));
      await q.locator('[data-cloud-view]').waitFor({ timeout: 240000 });
      await q.waitForFunction((n) => { const s = window.__mcadRender?.stats(); return s && s.objects > n; }, 0, { timeout: 240000, polling: 200 });
      await q.waitForFunction(() => !document.querySelector('[data-compute]'), null, { timeout: 120000 });
      ok(!q.url().includes('#'), `${who}: klíč nezůstal v adrese`);
      ok(Number(await q.locator('[data-cloud-view]').getAttribute('data-cloud-view')) >= PARTS * 0.9, `${who}: jiné zařízení ukazuje celou sestavu`);
      ok(!/TAJNY/.test(await q.locator('body').innerText()), `${who}: v náhledu nejsou názvy`);
      await q.waitForTimeout(1500);
      await shot(q, '7-jine-zarizeni');
      await q.locator('[data-cloud-keep]').click();
      ok((await q.locator('[data-cloud-keep]').innerText()).includes('Zapamatováno'), `${who}: Zapamatovat zde`);
      await open(q);
      ok((await hits(q)) >= PARTS * 0.9, `${who}: původní soubor na jiném zařízení otevřen z cloudu`);
      ok(!q.errs.length, `${who}: jiné zařízení bez chyb ${q.errs.slice(0, 2).join(' | ')}`);
      await other.ctx.close();

      // ── vypršení ──
      const dead = async (why) => {
        const s = await session(true);
        await s.p.goto(url.replace(/^https?:\/\/[^/]+/, BASE));
        await s.p.getByText('Uložená sestava v cloudu už není').waitFor({ timeout: 120000 });
        ok(true, `${who}: ${why} = srozumitelná hláška`);
        await shot(s.p, why === 'vypršení' ? '8-vyprselo' : '9-smazano');
        await s.ctx.close();
      };
      const set = [...srv.sets.values()][0];
      const exp = set.exp;
      set.exp = 0;
      await dead('vypršení');
      set.exp = exp;

      // ── smazání z Nastavení ──
      await settings(p);
      await p.locator('[data-cloud-sets]').getByRole('button', { name: 'Smazat', exact: true }).click();
      await p.locator('[data-ask]').getByRole('button', { name: 'OK', exact: true }).click();
      await p.getByText('Smazáno z cloudu.').waitFor({ timeout: 20000 });
      ok(srv.stored() === 0, `${who}: po smazání na serveru nezůstal žádný soubor`);
      await dead('smazaná sestava');
      await ctx.close();
    } catch (e) {
      ok(false, `${who}: ${e.message}`);
      for (const c of b.contexts()) for (const x of c.pages()) if (SHOTS) await x.screenshot({ path: path.join(SHOTS, `${who}-chyba.png`) }).catch(() => undefined);
      for (const c of b.contexts()) await c.close();
    }
    await srv.close();
  }
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})();
