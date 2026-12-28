// Vlna 28 (TA28-02 a 03, AD28-07): účet s heslem, firemní klíč a hlavní vypínač klikáním na PC i telefonu (412 px) proti skutečné
// migraci v místní databázi PostgreSQL. Vypnuto = nic nového vidět; zapnutí i vypnutí za běhu do minuty s rozdělanou prací;
// registrace s klíčem, platba, kolega, hesla a odkazy z e-mailu, stavy, výpadek, zrušení účtu. Správu dělá `srv.admin` (jako CRM).
//   E2E_BASE=… node e2e/cad-w28-tarify.e2e.cjs   (ONLY=pc | tel, E2E_SHOTS=složka)
const { chromium } = require('playwright');
const K = require('./lib/klik.cjs');
const { fakeBilling } = require('./lib/fake-billing.cjs');
const { ok, step } = K.suite('w28-tarify');
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS + '/' : '';
const DEV = { pc: {}, tel: { viewport: { width: 412, height: 915 } } };
const UCET = '19-2000145399/0800'; // příklad z popisu normy, ne skutečný účet
const IBAN = 'CZ6508000000192000145399';
const [UCETNI, KOLEGA, HESLO, HESLO2, HESLO3] = ['ucetni@example.test', 'kolega@example.test', 'prvni-heslo-1', 'druhe-heslo-2', 'treti-heslo-3'];

const btn = (p, name, scope = p) => scope.getByRole('button', { name, exact: typeof name === 'string' }).first();
const klik = async (p, loc) => { await loc.waitFor(); await loc.scrollIntoViewIfNeeded(); await K.press(p, loc); await p.waitForTimeout(200); };
const zavri = async (p) => { for (let i = 0; i < 3 && (await p.locator('[role="dialog"]').count()); i++) { await K.press(p, p.locator('[role="dialog"]').last().getByRole('button', { name: 'Zavřít', exact: true }).first()); await p.waitForTimeout(200); } };
/** telefon: nabídka Soubor; chvíli po otevření ještě klepnutí nebere */
const nabidka = async (p) => { await K.press(p, btn(p, 'Soubor')); await p.waitForTimeout(700); return p.locator('[data-cad-menu][role="menu"]').innerText(); };
const zavriNabidku = async (p) => { await K.press(p, p.locator('[data-cad-menu]').getByRole('button', { name: 'Zavřít', exact: true }).first()); await p.locator('[data-cad-menu]').first().waitFor({ state: 'detached' }); };
const nastaveni = async (p) => { await zavri(p); await klik(p, btn(p, /^Nastavení \(Ctrl/)); await p.waitForTimeout(500); };
const zalozka = (p) => btn(p, 'Můj účet', p.getByRole('dialog'));
/** Nastavení → Můj účet, vždy s čerstvým stavem ze serveru */
const ucet = async (p) => { await nastaveni(p); await klik(p, zalozka(p)); await p.waitForTimeout(500); };
const stav = async (p) => { await ucet(p); return p.locator('[data-billing-status]').getAttribute('data-billing-status'); };
const text = (p, q) => p.locator(q).first().innerText().then((t) => t.replace(/[\s\u00a0]+/g, ' '));
const potvrd = async (p) => { await klik(p, p.locator('[data-ask-ok]')); await p.waitForTimeout(500); };
const chyba = (p, slova) => p.locator('[data-billing-error]').filter({ hasText: slova }).first().waitFor().then(() => true, () => false);
/** Vyplní otevřený formulář přihlášení a odešle ho */
const vyplnit = async (p, { mail, heslo, klic, odeslat }) => {
  if (mail) await p.locator('[data-billing-mail]').fill(mail);
  if (heslo) await p.locator('[data-billing-login] [data-billing-password]').fill(heslo);
  if (klic) await p.locator('[data-billing-login] [data-billing-key-input]').fill(klic);
  await klik(p, btn(p, odeslat, p.locator('[data-billing-login]')));
};
const prihlas = async (p, mail, heslo) => { await vyplnit(p, { mail, heslo, odeslat: 'Přihlásit se' }); await p.locator('[data-billing-who]').waitFor(); };
const rozdelat = (p, n = 'Rozdělaný') => K.run(p, `nový díl "${n}"\nkvádr 40 30 10`);
const dil = (p) => K.volume(p).then((v) => Math.abs(v - 12) < 0.01);
/** nic nepřetéká do šířky a na telefonu má každé tlačítko a pole aspoň 44 px */
const vzhled = async (p, co) => {
  const v = await p.evaluate((tel) => {
    const d = [...document.querySelectorAll('[role="dialog"]')].pop() ?? document.body;
    const b = d.querySelector('.cad-dialog-obsah') ?? d;
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1 || b.scrollWidth > b.clientWidth + 1) bad.push(`přetéká do šířky (${b.scrollWidth} > ${b.clientWidth})`);
    if (tel) for (const e of (b.querySelector('[data-billing-tab]') ?? b).querySelectorAll('button, select, summary, input')) { const r = e.getBoundingClientRect(); if (r.width && r.height < 43.5) bad.push(`${(e.getAttribute('aria-label') || e.textContent || e.tagName).slice(0, 30)} ${Math.round(r.height)} px`); }
    return bad;
  }, p.kind === 'tel');
  ok(!v.length, `${co}: vejde se a jde trefit prstem ${v.slice(0, 5).join(' | ')}`);
};

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const kind of ['pc', 'tel']) {
    if (process.env.ONLY && process.env.ONLY !== kind) continue;
    const srv = await fakeBilling();
    const shot = async (p, n) => { if (S) { await p.waitForTimeout(250); await p.screenshot({ path: `${S}${kind}-${n}.png` }); } };
    const otevri = async () => { const p = await K.openCad(b, kind, DEV[kind]); p.hlaseni = 0; p.on('request', (r) => { if (r.url().includes('__mncad_report')) p.hlaseni++; }); return p; };
    const zapni = (p) => p.context().addInitScript((u) => { window.__mncadBilling = u; }, srv.url);
    const znovu = async (p, q = '') => { await p.goto('about:blank'); await p.goto(`${K.BASE()}/cad${q}`, { waitUntil: 'load' }); await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 }); if (/ucet/.test(q)) return; const c = btn(p, /Pokračovat v práci/); await c.waitFor({ timeout: 6000 }).catch(() => {}); if (await c.isVisible().catch(() => false)) { await K.press(p, c); await p.locator('[data-start-screen]').first().waitFor({ state: 'detached' }); } };
    /** kolik sekund trvalo, než se otevřené Nastavení samo přizpůsobilo vypínači */
    const pockej = async (p, state) => { const t = Date.now(); await zalozka(p).waitFor({ state, timeout: 70000 }); return Math.round((Date.now() - t) / 1000); };
    const p = await otevri();
    let klic;
    let vs;
    const nic = async () => {
      const menu = kind === 'tel' && (await zavri(p), await nabidka(p));
      if (menu) await zavriNabidku(p);
      await nastaveni(p);
      const vse = `${menu || ''} ${await p.evaluate(() => document.body.innerText)}`;
      return !(await zalozka(p).count()) && !(await p.locator('[data-billing-chip], [data-billing-bar], [data-billing-tab]').count()) && !/přihlásit|licenc|tarif|zaplat|firemní klíč/i.test(vse);
    };

    await step(`${kind}-vypnuto`, p, async () => {
      ok((await nic()) && !srv.log.length, 'bez nastavené databáze: nic nového a žádný dotaz');
      await zavri(p); await zapni(p); await znovu(p, '?ucet=1');
      await p.waitForTimeout(1500);
      ok(srv.log.length === 1 && srv.calls('cad_billing_on').length === 1 && !(await p.locator('[data-billing-tab]').count()), 'databáze bez migrace (404): jediný dotaz a odkaz na účet nic neotevře');
      srv.migrate(); srv.log.length = 0;
      await znovu(p); await rozdelat(p);
      ok((await nic()) && (await dil(p)) && srv.log.every((x) => x.path.endsWith('/cad_billing_on')), 'vypnuto: o placení ani přihlášení nikde ani slovo, jen dotaz na vypínač');
      ok(p.hlaseni === 0, 'žádné hlášení chyby');
      await shot(p, '01-vypnuto-nastaveni');
    });

    await step(`${kind}-zapnuti`, p, async () => {
      srv.admin('enable', { p_on: true });
      const s = await pockej(p, 'visible');
      ok(s <= 60 && (await dil(p)), `zapnutí se do otevřeného okna Nastavení promítlo za ${s} s a rozdělaný díl zůstal`);
      ok(!(await p.locator('[data-billing-tab]').count()), 'okno se samo nepřepnulo a nic nevyskočilo');
      srv.admin('account', { p_iban: IBAN });
      srv.admin('plan', { p_code: 'firma', p_month_price: 100050 });
      klic = srv.admin('firm', { p_name: 'Ukázková s.r.o.', p_email: 'firma@example.test', p_ico: null, p_plan: 'firma', p_trial_days: 0, p_seats: 2, p_until: null }).key;
      vs = srv.admin('request', { p_firm: srv.sql('select id from cad_billing_private.firms'), p_plan: 'firma', p_months: 1, p_vat: 21 });
    });
    const firma = () => srv.sql("select id from cad_billing_private.firms where name = 'Ukázková s.r.o.'");
    const uzivatel = (mail) => srv.sql(`select id from auth.users where email = '${mail}'`);

    await step(`${kind}-registrace`, p, async () => {
      await klik(p, zalozka(p));
      await p.locator('[data-billing-login="in"]').waitFor();
      await vzhled(p, 'přihlášení'); await shot(p, '02-prihlaseni');
      await vyplnit(p, { mail: 'neúplný', heslo: 'x', odeslat: 'Přihlásit se' });
      ok(await chyba(p, 'celý e-mail'), 'neúplný e-mail se neposílá');
      await vyplnit(p, { mail: UCETNI, heslo: 'nejaky-pokus', odeslat: 'Přihlásit se' });
      ok(await chyba(p, 'E-mail nebo heslo nesedí'), 'neznámý účet: E-mail nebo heslo nesedí');
      await klik(p, btn(p, 'Nemám účet'));
      await vyplnit(p, { mail: UCETNI, heslo: 'kratke', odeslat: 'Založit účet' });
      ok((await chyba(p, 'aspoň 10 znaků')) && !srv.calls('signup').length, 'krátké heslo se neposílá');
      await vyplnit(p, { heslo: HESLO, klic: 'MN-SPATNY', odeslat: 'Založit účet' });
      ok((await chyba(p, 'Tento firemní klíč neplatí')) && (await p.locator('[data-billing-key-input]').inputValue()) === 'MN-SPATNY', 'špatný klíč: účet je založený, klíč jde hned opravit');
      await vzhled(p, 'špatný klíč'); await shot(p, '03-spatny-klic');
      await p.locator('[data-billing-key-input]').fill(` ${klic.toLowerCase()} `);
      await klik(p, btn(p, 'Připojit se k firmě'));
      await p.locator('[data-billing-status="unpaid"]').waitFor();
      ok(!(await p.locator('[data-billing-pay]').count()) && /Firma nemá zaplaceno/.test(await text(p, '[data-billing-ask]')), 'kdo není kontakt pro platby, výzvu nevidí');
      ok(!JSON.stringify(await p.evaluate(() => ({ ...localStorage }))).includes(HESLO), 'heslo se v prohlížeči neukládá');
    });

    await step(`${kind}-platba`, p, async () => {
      srv.admin('member', { p_user: uzivatel(UCETNI), p_firm: firma(), p_pays: true });
      await ucet(p);
      const qr = await p.locator('[data-billing-pay] canvas').getAttribute('data-qr-text');
      ok(qr === `SPD*1.0*ACC:${IBAN}*AM:1210.61*CC:CZK*X-VS:${vs}*MSG:MNCAD ${vs}`, `kontakt pro platby vidí QR platbu (${qr})`);
      const pay = await text(p, '[data-billing-pay]');
      ok(pay.includes(UCET) && pay.includes(String(vs)) && pay.includes('1 210,61 Kč') && /daňový doklad/.test(pay), 'účet, symbol, částka i poznámka o dokladu jsou i slovy');
      ok(await p.locator('[data-billing-pay] canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) k++; return k / (d.length / 4) > 0.2; }), 'QR kód je nakreslený');
      await vzhled(p, 'nezaplaceno'); await shot(p, '04-nezaplaceno-platba');
      await zavri(p);
      ok(/Nezaplaceno/.test(await text(p, '[data-billing-bar="unpaid"]')) && (await dil(p)), 'v aplikaci je pruh, díl zůstal');
      await shot(p, '05-pruh-nezaplaceno');
      srv.admin('payments', { p_rows: [{ ref: 'z1', on: srv.sql('select cad_billing_private.today()'), amount: 121061, symbol: vs }] });
      ok((await stav(p)) === 'active' && !(await p.locator('[data-billing-pay], [data-billing-bar]').count()), 'po zaplacení firma běží, výzva i pruh zmizely');
      await vzhled(p, 'zaplaceno'); await shot(p, '06-zaplaceno');
      await klik(p, p.locator('[data-billing-how] summary'));
      await p.locator('[data-billing-how] li').last().scrollIntoViewIfNeeded(); await shot(p, '07-jak-to-funguje');
    });

    const k = await otevri();
    await step(`${kind}-kolega`, k, async () => {
      await zapni(k); await znovu(k, '?ucet=1');
      await k.locator('[data-billing-login="in"]').waitFor();
      ok(true, 'odkaz ?ucet=1 otevře přihlášení');
      srv.st.confirm = true;
      await klik(k, btn(k, 'Nemám účet'));
      await vyplnit(k, { mail: KOLEGA, heslo: HESLO, klic, odeslat: 'Založit účet' });
      ok(/poslali odkaz/.test(await text(k, '[data-billing-note]')), 'když server chce potvrdit e-mail, je řečeno, co dál');
      await vyplnit(k, { heslo: HESLO, odeslat: 'Přihlásit se' });
      ok(await chyba(k, 'potvrďte svůj e-mail'), 'bez potvrzení e-mailu se nepřihlásí a ví proč');
      await znovu(k, `?ucet=1${srv.mailLink(KOLEGA, 'signup')}`);
      ok(/E-mail je potvrzený/.test(await text(k, '[data-billing-note]')) && !/access_token/.test(k.url()) && !(await k.locator('[data-billing-who]').count()), 'odkaz z e-mailu potvrdí účet, sám nepřihlásí a z adresy zmizí');
      srv.st.confirm = false;
      await prihlas(k, KOLEGA, HESLO);
      await k.locator('[data-billing-status="free"]').waitFor();
      await vzhled(k, 'bez firmy'); await shot(k, '08-bez-firmy');
      await k.locator('[data-billing-key-input]').fill(klic);
      await klik(k, btn(k, 'Připojit se k firmě'));
      await k.locator('[data-billing-status="active"]').waitFor();
      ok(/znovu už ho nezadáváte/.test(await text(k, '[data-billing-firmkey]')), 'kolega zadal stejný klíč a má licenci firmy');
      srv.expire();
      await znovu(k); await ucet(k);
      ok((await k.locator('[data-billing-status="active"]').count()) === 1 && srv.log.some((x) => x.path.includes('refresh_token')), 'přihlášení vydrží znovunačtení i prošlý klíč');
    });

    await step(`${kind}-stavy`, k, async () => {
      const posun = (n) => srv.sql(`update cad_billing_private.firms set paid_until = cad_billing_private.today() - ${n} where id = '${firma()}'`);
      posun(5);
      ok((await stav(k)) === 'grace' && /obraťte se na ucetni@example\.test/.test(await text(k, '[data-billing-ask]')), 'po splatnosti: kolega ví, na koho se obrátit');
      await vzhled(k, 'odklad'); await shot(k, '09-odklad-kolega');
      await zavri(k);
      ok(/Po splatnosti · vše běží do/.test(await text(k, '[data-billing-bar="grace"]')), 'pruh říká, do kdy vše běží');
      posun(15);
      ok((await stav(k)) === 'unpaid' && (await rozdelat(k, 'Zdarma')) && (await dil(k)), 'po odkladu se placené věci vypnou samy, modelovat jde dál');
      srv.admin('block', { p_firm: firma(), p_reason: 'zkouška blokace' });
      ok((await stav(k)) === 'blocked' && /Důvod: zkouška blokace/.test(await text(k, '[data-billing-status]')), 'firma vidí blokaci i důvod');
      await vzhled(k, 'zablokováno'); await shot(k, '10-zablokovano');
      srv.admin('block', { p_firm: firma(), p_reason: null });
      srv.sql(`update cad_billing_private.firms set paid_until = null, trial_until = cad_billing_private.today() + 10; insert into cad_billing_private.usage select id, date_trunc('month', cad_billing_private.today())::date, 'compute_minutes', 120 from cad_billing_private.firms`);
      ok((await stav(k)) === 'trial' && /120 z 600 minut/.test(await text(k, '[data-billing-usage]')), 'zkušební doba a spotřeba minut');
      await shot(k, '11-zkouska');
      srv.admin('licence', { p_firm: firma(), p_plan: 'bez-omezeni', p_seats: null, p_until: 'infinity' });
      ok((await stav(k)) === 'active' && /bez časového omezení/.test(await text(k, '[data-billing-status]')) && /bez omezení/.test(await text(k, '[data-billing-usage]')), 'licence majitele: bez konce a bez omezení');
      await vzhled(k, 'bez omezení'); await shot(k, '12-bez-omezeni');
      await zavri(k);
      if (kind === 'pc') { srv.admin('licence', { p_firm: firma(), p_plan: 'firma', p_seats: null, p_until: null }); await stav(k); await zavri(k); ok(/Zkušební doba/.test(await text(k, '[data-billing-chip]')) && (await btn(k, 'Poptat výrobu').evaluate((e) => e.getBoundingClientRect().right <= innerWidth)), 'nejdelší štítek se vejde do horní lišty'); srv.admin('licence', { p_firm: firma(), p_plan: 'bez-omezeni', p_seats: null, p_until: 'infinity' }); }
      else { ok(/Můj účet: Zaplaceno/.test(await nabidka(k)), 'na telefonu je stav v nabídce Soubor'); await zavriNabidku(k); }
    });

    await step(`${kind}-hesla`, k, async () => {
      await ucet(k);
      await klik(k, btn(k, 'Změnit heslo'));
      const f = k.locator('[data-billing-newpass]');
      await f.locator('[data-billing-password="current-password"]').fill('spatne-heslo');
      await f.locator('[data-billing-password="new-password"]').fill(HESLO2);
      await klik(k, btn(k, 'Uložit heslo', f));
      ok(await chyba(k, 'E-mail nebo heslo nesedí'), 'bez dosavadního hesla se nové neuloží');
      await vzhled(k, 'účet'); await shot(k, '13-zmena-hesla');
      await f.locator('[data-billing-password="current-password"]').fill(HESLO);
      await klik(k, btn(k, 'Uložit heslo', f));
      await potvrd(k);
      ok(srv.log.some((x) => x.path.endsWith('scope=others')) && srv.sql(`select pass from auth.users where email = '${KOLEGA}'`) === HESLO2, 'heslo je změněné a ostatní zařízení odhlášená');
      await klik(k, btn(k, 'Odhlásit se'));
      ok(await k.evaluate(() => !localStorage.getItem('mn-cad-billing-v1')), 'odhlášení smaže přihlášení z prohlížeče');
      await klik(k, btn(k, 'Zapomenuté heslo'));
      await vyplnit(k, { mail: KOLEGA, odeslat: 'Poslat odkaz' });
      ok(/přijde na něj odkaz/.test(await text(k, '[data-billing-note]')) && srv.log.some((x) => x.path.startsWith('/auth/v1/recover?redirect_to=') && decodeURIComponent(x.path).endsWith('/cad?ucet=1')), 'zapomenuté heslo pošle odkaz zpět do MNCADu');
      await znovu(k, '?ucet=1#error=access_denied&error_code=otp_expired');
      ok(/už neplatí/.test(await text(k, '[data-billing-note]')), 'prošlý odkaz nabídne nový');
      await znovu(k, `?ucet=1${srv.mailLink(KOLEGA, 'recovery')}`);
      await k.locator('[data-billing-login="reset"]').waitFor(); await shot(k, '14-nove-heslo');
      await vyplnit(k, { heslo: HESLO3, odeslat: 'Uložit heslo' });
      ok(/Heslo je změněné/.test(await text(k, '[data-billing-note]')), 'odkaz nastaví nové heslo');
      await prihlas(k, KOLEGA, HESLO3);
      ok(true, 'nové heslo platí');
    });

    await step(`${kind}-odchod`, k, async () => {
      await ucet(k);
      await klik(k, btn(k, 'Odebrat se z firmy'));
      await shot(k, '15-odebrat-se');
      await potvrd(k);
      await k.locator('[data-billing-status="free"]').waitFor();
      ok(srv.sql(`select count(*) from cad_billing_private.members where user_id = '${uzivatel(KOLEGA)}'`) === '0' && !!uzivatel(KOLEGA), 'odchod z firmy: licence neplatí, účet zůstává');
      const [d] = await Promise.all([k.waitForEvent('download'), klik(k, btn(k, 'Stáhnout moje data'))]);
      ok(JSON.stringify(require('fs').readFileSync(await d.path(), 'utf8')).includes(KOLEGA), 'moje data jdou stáhnout');
      await klik(k, btn(k, 'Odhlásit všude')); await potvrd(k);
      await k.locator('[data-billing-login="in"]').waitFor();
      ok(srv.log.some((x) => x.path.endsWith('scope=global')), 'odhlásit všude');
      await prihlas(k, KOLEGA, HESLO3);
      await rozdelat(k);
      await klik(k, btn(k, 'Zrušit účet'));
      await k.locator('[data-billing-delete] [data-billing-password]').fill(HESLO3);
      await vzhled(k, 'zrušení účtu'); await shot(k, '16-zrusit-ucet');
      await klik(k, btn(k, 'Zrušit účet natrvalo'));
      await k.locator('[data-billing-login="in"]').waitFor();
      ok(!uzivatel(KOLEGA) && (await dil(k)), 'účet je zrušený, práce v počítači zůstala');
    });

    await step(`${kind}-vypadek`, p, async () => {
      await nastaveni(p);
      srv.st.down = true;
      const s = await pockej(p, 'detached');
      ok(s <= 65 && (await dil(p)), `server neodpovídá: přihlášení po ${s} s zmizí, díl zůstal`);
      ok((await rozdelat(p, 'Bez spojení')) && (await dil(p)), 'program bez serveru funguje');
      srv.st.down = false;
      await pockej(p, 'visible');
      ok((await stav(p)) === 'active' && /ucetni@example\.test/.test(await text(p, '[data-billing-who]')), 'po návratu spojení je člověk dál přihlášený');
    });

    await step(`${kind}-vypnuti`, p, async () => {
      srv.admin('enable', { p_on: false });
      const s = await pockej(p, 'detached');
      ok(s <= 60 && (await p.getByRole('dialog').count()) === 1 && (await dil(p)), `vypnutí zavře jen kartu účtu (za ${s} s), okno i díl zůstaly`);
      ok(await nic(), 'po vypnutí zase o placení ani přihlášení nikde ani slovo');
      srv.admin('enable', { p_on: true });
      await znovu(p); await zavri(p);
      ok((await stav(p)) === 'active', 'po novém zapnutí se pokračuje bez nového přihlášení a klíče');
      ok(p.hlaseni + k.hlaseni === 0 && !p.errs.length && !k.errs.length, `žádné hlášení ani pád (${p.hlaseni + k.hlaseni}, ${[...p.errs, ...k.errs].join(' | ')})`);
    });
    for (const x of [p, k]) await x.context().close();
    srv.close();
  }
  await b.close();
})().then(() => process.exit(), (e) => { console.error('FAIL: ' + (e.stack || e)); process.exit(1); });
