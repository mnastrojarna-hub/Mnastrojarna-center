// Vlna 28 (TA28-02 až 05): celý oběh tarifů klikáním na PC i telefonu proti skutečné migraci v místní databázi PostgreSQL.
// Majitel zapne tarify a založí firmu → výzva → firma se přihlásí kódem, vidí platbu a QR → výpis z banky → zaplaceno →
// období skončí → odklad → vypnuto → platba s ručním přiřazením → zase běží; blokace, kolega, výpadek, vypnutí. Údaje jsou umělé.
//   E2E_BASE=… node e2e/cad-w28-tarify.e2e.cjs   (ONLY=pc | tel, E2E_SHOTS=složka)
const { chromium } = require('playwright');
const K = require('./lib/klik.cjs');
const { fakeBilling } = require('./lib/fake-billing.cjs');
const { ok, step } = K.suite('w28-tarify');
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS + '/' : '';
const DEV = { pc: {}, tel: { viewport: { width: 412, height: 915 } } };
const UCET = '19-2000145399/0800'; // příklad z popisu normy, ne skutečný účet
const IBAN = 'CZ6508000000192000145399';
const SEF = 'sef@example.test';

const btn = (p, name, scope = p) => scope.getByRole('button', { name, exact: typeof name === 'string' }).first();
const klik = async (p, loc) => { await loc.waitFor(); await loc.scrollIntoViewIfNeeded(); await K.press(p, loc); await p.waitForTimeout(200); };
const zavri = async (p) => { for (let i = 0; i < 3 && (await p.locator('[role="dialog"]').count()); i++) { await K.press(p, p.locator('[role="dialog"]').last().getByRole('button', { name: 'Zavřít', exact: true }).first()); await p.waitForTimeout(200); } };
/** Nastavení → Tarif, vždy s čerstvým stavem ze serveru */
const nastaveni = async (p) => { await zavri(p); await klik(p, btn(p, /^Nastavení \(Ctrl/)); await p.waitForTimeout(500); };
const tarif = async (p) => { await nastaveni(p); await klik(p, btn(p, 'Tarif', p.getByRole('dialog'))); await p.waitForTimeout(500); };
const stav = async (p) => { await tarif(p); return p.locator('[data-billing-status]').getAttribute('data-billing-status'); };
const text = (p, q) => p.locator(q).first().innerText().then((t) => t.replace(/[\s\u00a0]+/g, ' '));
const pole = (scope, f) => scope.locator(`[data-f="${f}"]`).first();
const pis = async (p, loc, v) => { await loc.scrollIntoViewIfNeeded(); await loc.fill(String(v)); await loc.blur(); await p.waitForTimeout(80); };
const potvrd = async (p) => { await klik(p, p.locator('[data-ask-ok]')); await p.waitForTimeout(500); };
const prihlas = async (p, mail, kod) => {
  await p.locator('[data-billing-mail]').fill(mail);
  await klik(p, btn(p, 'Poslat kód'));
  await p.locator('[data-billing-code]').waitFor();
  await p.locator('[data-billing-code]').fill(kod);
  await klik(p, btn(p, 'Přihlásit se'));
};
/** nic nepřetéká do šířky a na telefonu má každé tlačítko a pole aspoň 44 px */
const vzhled = async (p, co) => {
  const v = await p.evaluate((tel) => {
    const d = [...document.querySelectorAll('[role="dialog"]')].pop() ?? document.body;
    const b = d.querySelector('.cad-dialog-obsah') ?? d;
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1 || b.scrollWidth > b.clientWidth + 1) bad.push(`přetéká do šířky (${b.scrollWidth} > ${b.clientWidth})`);
    if (tel) for (const e of (b.querySelector('[data-billing-tab], [data-billing-admin]') ?? b).querySelectorAll('button, select, summary, input:not([type="checkbox"], [type="file"])')) { const r = e.getBoundingClientRect(); if (r.width && r.height < 43.5) bad.push(`${(e.getAttribute('aria-label') || e.textContent || e.dataset.f || e.tagName).slice(0, 30)} ${Math.round(r.height)} px`); }
    return bad;
  }, p.kind === 'tel');
  ok(!v.length, `${co}: vejde se a jde trefit prstem ${v.slice(0, 5).join(' | ')}`);
};

const cp1250 = { á: 0xe1, č: 0xe8, Č: 0xc8, é: 0xe9, ě: 0xec, í: 0xed, ř: 0xf8, š: 0x9a, ů: 0xf9, ú: 0xfa, ý: 0xfd, ž: 0x9e };
const win = (t) => Buffer.from([...t].map((c) => cp1250[c] ?? c.charCodeAt(0)));
const kc = (h) => (h / 100).toFixed(2).replace('.', ',');
const csv = (den, rows) => win(`Výpis pohybů;umělá data\r\n\r\n"ID pohybu";"Datum";"Objem";"Měna";"Název protiúčtu";"VS"\r\n${rows.map((r) => `"${r.id}";"${den.split('-').reverse().join('.')}";"${kc(r.h)}";"CZK";"Tajný plátce č. ${r.id}";"${r.vs}"`).join('\r\n')}\r\n`);
const gpc = (den, r) => { const [y, m, d] = den.split('-'); const dd = d + m + y.slice(2); return win(`074${'0'.repeat(125)}\r\n075${'0'.repeat(16)}${'9'.repeat(16)}${String(r.id).padStart(13, '0')}${String(r.h).padStart(12, '0')}2${String(r.vs).padStart(10, '0')}${'0'.repeat(20)}${dd}${'Tajný plátce'.padEnd(20)}00203${dd}\r\n`); };
const vypis = async (p, name, buffer) => {
  const [ch] = await Promise.all([p.waitForEvent('filechooser'), klik(p, btn(p, 'Vybrat výpis…'))]);
  await ch.setFiles({ name, mimeType: 'text/plain', buffer });
  await p.locator('[data-billing-preview], [data-billing-error]').first().waitFor();
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const kind of ['pc', 'tel']) {
    if (process.env.ONLY && process.env.ONLY !== kind) continue;
    const srv = await fakeBilling();
    const den = srv.sql("select (now() at time zone 'Europe/Prague')::date");
    const shot = async (p, n) => { if (S) { await p.waitForTimeout(250); await p.screenshot({ path: `${S}${kind}-${n}.png` }); } };
    const otevri = async () => { const p = await K.openCad(b, kind, DEV[kind]); p.hlaseni = 0; p.on('request', (r) => { if (r.url().includes('__mncad_report')) p.hlaseni++; }); return p; };
    const zapni = async (p) => { await p.context().addInitScript((u) => { window.__mncadBilling = u; }, srv.url); await p.evaluate((u) => { window.__mncadBilling = u; }, srv.url); };
    const znovu = async (p, q = '') => { await p.goto(`${K.BASE()}/cad${q}`, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }); if (q) return; const c = btn(p, /Pokračovat v práci/); await c.waitFor({ timeout: 6000 }).catch(() => {}); if (await c.isVisible().catch(() => false)) { await K.press(p, c); await p.locator('[data-start-screen]').first().waitFor({ state: 'detached' }); } };
    const firma = await otevri();
    let majitel;
    const tabu = (p) => btn(p, 'Tarif', p.getByRole('dialog')).count();

    await step(`${kind}-vypnuto`, firma, async () => {
      await nastaveni(firma);
      ok(!(await tabu(firma)) && !srv.log.length, 'bez zapnutí: v Nastavení nic nového a žádný dotaz');
      await zapni(firma); await znovu(firma);
      ok(!srv.log.length, 'nepřihlášený se při otevření programu neptá');
      await nastaveni(firma);
      ok(!(await tabu(firma)) && srv.calls('cad_billing_me').length === 1, 'server bez migrace (404): jeden dotaz až v Nastavení a nic nového vidět');
      srv.migrate();
      await nastaveni(firma);
      ok(!(await tabu(firma)), 'migrace nasazená, tarify vypnuté: pořád nic nového');
      ok(!(await firma.locator('[data-billing-chip], [data-billing-bar]').count()) && firma.hlaseni === 0, 'žádný štítek ani pruh a žádné hlášení chyby');
      await zavri(firma);
    });

    await step(`${kind}-majitel`, firma, async () => {
      majitel = await otevri();
      await zapni(majitel); await znovu(majitel, '?tarif=1');
      await majitel.locator('[data-billing-login="mail"]').waitFor();
      ok(true, 'adresa ?tarif=1 otevře přihlášení');
      await vzhled(majitel, 'přihlášení'); await shot(majitel, '01-prihlaseni');
      await majitel.locator('[data-billing-mail]').fill('spravce');
      await klik(majitel, btn(majitel, 'Poslat kód'));
      ok(/celý e-mail/.test(await text(majitel, '[data-billing-error]')) && !srv.calls('otp').length, 'neúplný e-mail se neposílá');
      await prihlas(majitel, 'Spravce@example.test', '000000');
      ok(/Kód nesedí/.test(await text(majitel, '[data-billing-error]')), 'špatný kód řekne, co s tím');
      ok(await btn(majitel, /Poslat nový kód \(za/).isDisabled(), 'nový kód jde poslat až po minutě');
      await vzhled(majitel, 'kód'); await shot(majitel, '02-kod');
      await majitel.locator('[data-billing-code]').fill(`${srv.KOD.slice(0, 3)} ${srv.KOD.slice(3)}`);
      await klik(majitel, btn(majitel, 'Přihlásit se'));
      await majitel.locator('[data-billing-who]').waitFor();
      ok(/Tarify zatím neběží/.test(await text(majitel, '[data-billing-tab]')) && !(await majitel.locator('[data-billing-owner]').count()), 'kdo není správce, správu nevidí');
      srv.sql("insert into cad_billing_private.admins select id from auth.users where email = 'spravce@example.test'");
      srv.expire();
      await znovu(majitel, '?tarif=1');
      await majitel.locator('[data-billing-owner]').waitFor();
      ok(srv.log.some((x) => x.path.includes('refresh_token')), 'přihlášení vydrží znovunačtení i prošlý klíč');
      await klik(majitel, btn(majitel, 'Správa tarifů…'));
      await klik(majitel, btn(majitel, 'Ceny a zapnutí'));
      const sp = majitel.locator('[data-billing-admin]');
      await pis(majitel, pole(sp, 'account'), '19-2000145398/0800');
      await klik(majitel, btn(majitel, 'Uložit', sp));
      ok(/nesedí/.test(await text(majitel, '[data-billing-error]')) && !srv.calls('cad_billing_admin_account').length, 'překlep v čísle účtu se pozná a neuloží');
      await pis(majitel, pole(sp, 'account'), UCET);
      await klik(majitel, btn(majitel, 'Uložit', sp));
      for (const [kod, cena] of [['firma', '1000,50'], ['vykon', '2500.5']]) {
        const r = sp.locator(`[data-billing-price="${kod}"]`);
        await pis(majitel, r.locator('input'), cena);
        await klik(majitel, btn(majitel, 'Uložit', r));
        await majitel.waitForTimeout(400);
      }
      ok(srv.sql("select string_agg(month_price::text, ',' order by sort) from cad_billing_private.plans") === '0,100050,250050' && srv.sql('select account from cad_billing_private.settings') === IBAN, 'ceny s čárkou i tečkou a účet jsou v databázi');
      await vzhled(majitel, 'ceny'); await shot(majitel, '03-sprava-ceny');
      await klik(majitel, sp.locator('[data-billing-switch] label'));
      ok(/Zapnout tarify/.test(await text(majitel, '[data-ask-title]')), 'zapnutí se ptá');
      await shot(majitel, '04-sprava-zapnout');
      await potvrd(majitel);
      ok((await majitel.locator('[data-billing-switch="on"]').count()) === 1 && srv.sql('select enabled from cad_billing_private.settings') === 't', 'tarify jsou zapnuté');
    });

    const sprava = async () => { await tarif(majitel); await klik(majitel, btn(majitel, 'Správa tarifů…')); await majitel.locator('[data-billing-counts]').waitFor(); };
    const radek = (n) => majitel.locator(`[data-billing-firm="${n}"]`);
    const rozbal = async (n) => { const h = radek(n).locator('button[aria-expanded]').first(); if ((await h.getAttribute('aria-expanded')) !== 'true') await klik(majitel, h); };
    const zaloz = async (nazev, mail, zk) => {
      await klik(majitel, btn(majitel, 'Nová firma'));
      const f = majitel.locator('[data-billing-new]');
      await pis(majitel, pole(f, 'name'), nazev); await pis(majitel, pole(f, 'email'), mail); await pis(majitel, pole(f, 'trial'), zk);
      if (zk) await shot(majitel, '05-sprava-nova-firma');
      await klik(majitel, btn(majitel, 'Založit firmu'));
      await radek(nazev).waitFor();
    };
    const vyzva = async (n, mesicu) => {
      await rozbal(n);
      const f = radek(n).locator('[data-billing-request-form]');
      await pis(majitel, pole(f, 'months'), mesicu);
      const pred = srv.sql('select coalesce(max(symbol), 0) from cad_billing_private.requests');
      await klik(majitel, btn(majitel, 'Vystavit výzvu', f));
      await majitel.waitForFunction((x) => Math.max(0, ...[...document.querySelectorAll('[data-billing-request]')].map((e) => +e.dataset.billingRequest)) > +x, pred);
      return srv.sql('select max(symbol) from cad_billing_private.requests');
    };

    await step(`${kind}-firma`, majitel ?? firma, async () => {
      await klik(majitel, btn(majitel, 'Firmy', majitel.locator('[data-billing-admin]')));
      await zaloz('Zkoušející a.s.', 'zkousi@example.test', 14);
      await zaloz('Ukázková s.r.o.', SEF, 0);
      ok((await radek('Zkoušející a.s.').getAttribute('data-state')) === 'trial' && (await radek('Ukázková s.r.o.').getAttribute('data-state')) === 'unpaid', 'nová firma: se zkušební dobou zkouší, bez ní čeká na platbu');
      const vs = await vyzva('Ukázková s.r.o.', 1);
      ok(/čeká 1 210,61 Kč/.test(await text(majitel, '[data-billing-firm="Ukázková s.r.o."]')), 'výzva má cenu s DPH a firma „čeká“, nedluží');
      await vzhled(majitel, 'firma ve správě'); await shot(majitel, '06-sprava-firma');

      await nastaveni(firma);
      await klik(firma, btn(firma, 'Tarif', firma.getByRole('dialog')));
      await prihlas(firma, SEF, srv.KOD);
      await firma.locator('[data-billing-status="unpaid"]').waitFor();
      const qr = await firma.locator('[data-billing-pay] canvas').getAttribute('data-qr-text');
      ok(qr === `SPD*1.0*ACC:${IBAN}*AM:1210.61*CC:CZK*X-VS:${vs}*MSG:MNCAD ${vs}`, `firma vidí QR platbu (${qr})`);
      const pay = await text(firma, '[data-billing-pay]');
      ok(pay.includes(UCET) && pay.includes(vs) && pay.includes('1 210,61 Kč') && /daňový doklad/.test(pay), 'účet, symbol, částka i poznámka o dokladu jsou i slovy');
      ok(await firma.locator('[data-billing-pay] canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) k++; return k / (d.length / 4) > 0.2; }), 'QR kód je nakreslený');
      await vzhled(firma, 'nezaplaceno'); await shot(firma, '10-stav-nezaplaceno');

      await firma.locator('[data-billing-member]').first().waitFor();
      ok(/Víc lidí tarif, který teď platí, nedovoluje/.test(await text(firma, '[data-billing-people]')) && !(await firma.locator('[data-billing-invite]').count()), 'bez zaplacení kolegu přidat nejde a je řečeno proč');
      await zavri(firma);
      ok((await firma.locator('[data-billing-bar="unpaid"]').count()) === 1, 'v aplikaci je nenápadný pruh');
      await shot(firma, '11-pruh-nezaplaceno');
    });

    await step(`${kind}-vypis`, majitel ?? firma, async () => {
      const vs = srv.sql('select max(symbol) from cad_billing_private.requests');
      const plat = [{ id: 71, h: 121061, vs }, { id: 72, h: 4200, vs: '777' }, { id: 73, h: -9900, vs: '' }];
      await klik(majitel, btn(majitel, /^Platby/, majitel.locator('[data-billing-admin]')));
      await vypis(majitel, 'neco.csv', Buffer.from('to;neni;vypis\n1;2;3\n'));
      ok(/nenašel platby/.test(await text(majitel, '[data-billing-error]')), 'jiný soubor odmítne srozumitelně');
      await vypis(majitel, 'vypis.csv', csv(den, plat));
      ok((await majitel.locator('[data-billing-move]').count()) === 1 && /zaplatí výzvu firmy Ukázková s\.r\.o\./.test(await text(majitel, '[data-billing-move="pays"]')), 'náhled: platba firmy je vybraná, cizí platba se nenabízí');
      await klik(majitel, btn(majitel, 'Ukázat i ostatní platby (1)'));
      ok(!(await majitel.locator('[data-billing-move="other"] input').isChecked()), 'cizí platba se ukáže na přání a zůstane nezaškrtnutá');
      await vzhled(majitel, 'náhled výpisu'); await shot(majitel, '07-sprava-vypis');
      ok(!srv.calls('cad_billing_admin_payments').length, 'před potvrzením se nic neposlalo');
      await klik(majitel, btn(majitel, 'Odeslat platby (1)'));
      ok(/Spárováno 1/.test(await text(majitel, '[data-billing-done]')), 'platba se spárovala');
      const poslano = srv.calls('cad_billing_admin_payments')[0].body;
      ok(!/plátce|777|ID pohybu/i.test(poslano) && Object.keys(JSON.parse(poslano).p_rows[0]).sort().join() === 'amount,on,ref,symbol', `na server šly jen čtyři údaje (${poslano})`);
      await vypis(majitel, 'vypis.csv', csv(den, plat));
      await klik(majitel, btn(majitel, 'Odeslat platby (1)'));
      ok(/nahráno už dřív 1/.test(await text(majitel, '[data-billing-done]')), 'stejný výpis podruhé nic nezapočte');
      ok((await stav(firma)) === 'active' && !(await firma.locator('[data-billing-pay]').count()), 'firma má zaplaceno a platba zmizela');
      await vzhled(firma, 'zaplaceno'); await shot(firma, '12-stav-zaplaceno');
    });

    await step(`${kind}-kolega`, firma, async () => {
      await firma.locator('[data-billing-invite]').fill('Kolega@example.test');
      await klik(firma, btn(firma, 'Přidat'));
      await firma.locator('[data-billing-member="kolega@example.test"]').waitFor();
      ok(/pozván/.test(await text(firma, '[data-billing-member="kolega@example.test"]')), 'kolega je pozvaný');
      await shot(firma, '13-lide');
      await klik(firma, btn(firma, 'Odhlásit se'));
      await firma.locator('[data-billing-login="mail"]').waitFor();
      ok(await firma.evaluate(() => !localStorage.getItem('mn-cad-billing-v1')) && srv.log.some((x) => x.path.includes('/logout')), 'odhlášení smaže přihlášení v prohlížeči i na serveru');
      await prihlas(firma, 'kolega@example.test', srv.KOD);
      await firma.locator('[data-billing-status="active"]').waitFor();
      ok(!(await firma.locator('[data-billing-people], [data-billing-owner]').count()), 'kolega má tarif firmy, lidi ani tarify nespravuje');
      await klik(firma, btn(firma, 'Odhlásit se'));
      await prihlas(firma, SEF, srv.KOD);
      const k = firma.locator('[data-billing-member="kolega@example.test"]');
      await k.waitFor();
      ok(/přihlášen/.test(await k.innerText()), 'správce vidí, že se kolega přihlásil');
      await klik(firma, btn(firma, 'Odebrat', k));
      await potvrd(firma);
      ok(!(await k.count()), 'kolegu jde odebrat');
    });

    await step(`${kind}-cas`, firma, async () => {
      const posun = (n) => srv.sql(`update cad_billing_private.firms set paid_until = cad_billing_private.today() - ${n} where email = '${SEF}'`);
      posun(5);
      ok((await stav(firma)) === 'grace', 'po konci období běží odklad');
      await vzhled(firma, 'odklad'); await shot(firma, '14-stav-odklad');
      await zavri(firma);
      ok(/Po splatnosti · vše běží do/.test(await text(firma, '[data-billing-bar="grace"]')), 'pruh říká, do kdy vše běží');
      await shot(firma, '15-pruh-odklad');
      posun(15);
      ok((await stav(firma)) === 'unpaid', 'po odkladu se placené věci vypnou samy');
      ok(await K.run(firma, 'nový díl "Zdarma"\nskica XY: obdélník 40 30\nvysunout 10').then((t) => !/✗/.test(t)), 'modelovat jde dál');
      await sprava();
      ok((await majitel.locator('[data-billing-firm]').first().getAttribute('data-billing-firm')) === 'Ukázková s.r.o.', 'kdo neplatí, je ve správě první');
      const vs = await vyzva('Ukázková s.r.o.', 12);
      srv.sql(`update cad_billing_private.requests set issued_on = issued_on - 20, due_on = due_on - 20 where symbol = ${vs}`);
      await sprava();
      ok(/dluží 14 527,26 Kč/.test(await text(majitel, '[data-billing-firm="Ukázková s.r.o."]')) && /Po splatnosti celkem 14 527,26 Kč/.test(await text(majitel, '[data-billing-owed]')), 'po splatnosti je vidět, kdo a kolik dluží');
      await vzhled(majitel, 'přehled firem'); await shot(majitel, '08-sprava-prehled');
      await klik(majitel, btn(majitel, /^Platby/, majitel.locator('[data-billing-admin]')));
      await vypis(majitel, 'vypis.gpc', gpc(den, { id: 91, h: 1452700, vs }));
      ok(/částka má být 14 527,26 Kč/.test(await text(majitel, '[data-billing-move="amount"]')), 'výpis GPC: nesedící částka je vidět už v náhledu');
      await klik(majitel, btn(majitel, 'Odeslat platby (1)'));
      await majitel.locator('[data-billing-unmatched="1"]').waitFor();
      ok((await stav(firma)) === 'unpaid', 'nesedící částka sama nic nezapne');
      await vzhled(majitel, 'nespárované');
      await klik(majitel, btn(majitel, 'Přiřadit', majitel.locator('[data-billing-payment]')));
      ok(/Chybí 0,26 Kč/.test(await text(majitel, '[data-ask-body]')), 'ruční přiřazení upozorní na rozdíl');
      await shot(majitel, '09-sprava-nesedi');
      await potvrd(majitel);
      ok((await majitel.locator('[data-billing-unmatched="0"]').count()) === 1 && (await stav(firma)) === 'active', 'po přiřazení firma zase běží');
      // platba, která s tarify nesouvisí, se dá odložit
      await vypis(majitel, 'vypis.csv', csv(den, [{ id: 95, h: 3300, vs: '2800999' }]));
      await klik(majitel, btn(majitel, 'Odeslat platby (1)'));
      await majitel.locator('[data-billing-unmatched="1"]').waitFor();
      await klik(majitel, btn(majitel, 'Nepatří sem', majitel.locator('[data-billing-payment]')));
      await potvrd(majitel);
      ok((await majitel.locator('[data-billing-unmatched="0"]').count()) === 1, 'cizí platba jde odložit');
    });

    await step(`${kind}-blokace`, majitel ?? firma, async () => {
      await sprava();
      const vs = await vyzva('Ukázková s.r.o.', 2);
      const r = radek('Ukázková s.r.o.');
      await klik(majitel, btn(majitel, 'Zrušit výzvu', r.locator(`[data-billing-request="${vs}"]`)));
      await potvrd(majitel);
      ok(!(await majitel.locator(`[data-billing-request="${vs}"]`).count()) && srv.sql(`select void_at is not null from cad_billing_private.requests where symbol = ${vs}`) === 't', 'výzva jde zrušit');
      await klik(majitel, btn(majitel, 'Zablokovat…', r));
      await majitel.locator('[data-ask-ok]').click();
      ok(/důvod/.test(await text(majitel, '[data-ask-error]')), 'bez důvodu zablokovat nejde');
      await majitel.locator('[data-ask-input]').fill('zkouška blokace');
      await potvrd(majitel);
      ok((await r.getAttribute('data-state')) === 'blocked', 'firma je zablokovaná');
      ok((await stav(firma)) === 'blocked' && /Důvod: zkouška blokace/.test(await text(firma, '[data-billing-status]')), 'firma vidí blokaci i důvod');
      await vzhled(firma, 'zablokováno'); await shot(firma, '16-stav-zablokovano');
      await rozbal('Ukázková s.r.o.');
      await klik(majitel, btn(majitel, 'Odblokovat', r));
      await potvrd(majitel);
      ok((await stav(firma)) === 'active', 'odblokování vrátí zaplacené');
      await rozbal('Zkoušející a.s.');
      await pis(majitel, pole(radek('Zkoušející a.s.'), 'trial'), 30);
      await klik(majitel, btn(majitel, 'Dát zkušební dobu', radek('Zkoušející a.s.')));
      ok(srv.sql("select trial_until - cad_billing_private.today() from cad_billing_private.firms where name like 'Zkou%'") === '30', 'zkušební dobu jde prodloužit');
    });

    await step(`${kind}-stavy`, firma, async () => {
      const nastav = (x) => srv.sql(`update cad_billing_private.firms set ${x} where email = '${SEF}'`);
      nastav('paid_until = null, trial_until = cad_billing_private.today() + 10');
      srv.sql(`insert into cad_billing_private.usage select id, date_trunc('month', cad_billing_private.today())::date, 'compute_minutes', 120 from cad_billing_private.firms where email = '${SEF}'`);
      ok((await stav(firma)) === 'trial' && /120 z 600 minut/.test(await text(firma, '[data-billing-usage]')), 'zkušební doba a spotřeba minut');
      await vzhled(firma, 'zkouška'); await shot(firma, '17-stav-zkouska');
      if (kind === 'pc') { await zavri(firma); ok(/Zkušební doba · do/.test(await text(firma, '[data-billing-chip]')), 'štítek v horní liště'); }
      else { await zavri(firma); await K.press(firma, btn(firma, 'Soubor')); ok(await firma.locator('[data-cad-menu]').getByRole('button', { name: /Tarif: Zkušební doba · do/ }).count() === 1, 'na telefonu je stav v nabídce Soubor'); await firma.keyboard.press('Escape'); }
      nastav("plan = 'zdarma', trial_until = null");
      ok((await stav(firma)) === 'free', 'tarif Zdarma');
      await vzhled(firma, 'zdarma'); await shot(firma, '18-stav-zdarma');
      nastav("plan = 'firma', paid_until = cad_billing_private.today() + 20");
    });

    await step(`${kind}-vypadek`, firma, async () => {
      srv.st.down = true;
      await tarif(firma);
      ok(/Přihlášen/.test(await text(firma, '[data-billing-who]')), 'bez spojení zůstane přihlášený');
      await zavri(firma);
      ok(await K.run(firma, 'nový díl "Bez spojení"\nskica XY: obdélník 20 20\nvysunout 5').then((t) => !/✗/.test(t)), 'program bez serveru tarifů funguje');
      srv.st.down = false;
      ok((await stav(firma)) === 'active', 'po návratu spojení je stav zpátky');
      await zavri(firma);
      ok(firma.hlaseni === 0 && !firma.errs.length && !majitel.errs.length, `žádné hlášení ani pád (${firma.hlaseni}, ${[...firma.errs, ...majitel.errs].join(' | ')})`);
    });

    await step(`${kind}-vypnout`, majitel ?? firma, async () => {
      await sprava();
      await klik(majitel, btn(majitel, 'Ceny a zapnutí'));
      await klik(majitel, majitel.locator('[data-billing-switch] label'));
      await potvrd(majitel);
      ok((await majitel.locator('[data-billing-switch="off"]').count()) === 1, 'majitel tarify vypne');
      await znovu(firma);
      await nastaveni(firma);
      ok(!(await tabu(firma)) && !(await firma.locator('[data-billing-chip], [data-billing-bar]').count()), 'po vypnutí firma nevidí nic');
    });
    for (const p of [firma, majitel]) await p?.context().close();
    srv.close();
  }
  await b.close();
})().then(() => process.exit(), (e) => { console.error('FAIL: ' + (e.stack || e)); process.exit(1); });
