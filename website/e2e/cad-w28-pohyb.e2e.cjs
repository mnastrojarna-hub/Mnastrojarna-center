// Vlna 28 (KT28) – pohyb a sestavy klikáním: PC i telefon, syntetická geometrie.
//  pruzina  změna hodnoty vazby ve stromu posune předepjatou pružinu: hláška, zápis u pružiny a co ji drží (KT28-07)
//  soukoli  obrácený smysl otáčení soukolí: varování ve stromu, oprava tlačítkem, druh soukolí a šipky ve 3D (KT28-15)
//  remen    plochý a klínový řemen na vlastních kolech: druh, průměry, délka, kolize v pohybu (KT28-18)
//  retez    řetěz po dráze tlačítkem u vazby: počet článků, přebytek, napínání počtem, pohyb, smazání (KT28-18)
//  overeni  pohyb bez kritéria je neověřený; kritérium zdvihu, ověření, změna motoru a špatný zdvih v panelu studie (KT28-13)
//  klika    klikový mechanismus jen ze souosostí: zapnutím poslední vazby se složí, otáčka se spojitou kontrolou a pád pístu bez úletu energie
// Spuštění: E2E_BASE=http://127.0.0.1:<port> node e2e/cad-w28-pohyb.e2e.cjs <složka> (ONLY=tel-pruzina jen část)
const K = require('./lib/klik.cjs');
const { S, ok, step } = K.suite('w28-pohyb', process.argv[2]);
const shot = (p, n) => p.screenshot({ path: `${S}${n}.png` });
const hit = async (p, sel) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await K.press(p, l); await p.waitForTimeout(350); };
const fits = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }, sel);
/** strom sestavy: na telefonu v bočním okně */
const tree = async (p) => { if (p.kind === 'tel' && !(await p.locator('[data-mates-list]').first().isVisible().catch(() => false))) { await K.press(p, p.getByRole('button', { name: 'Správce historie' }).locator('visible=true').first()); await p.waitForTimeout(500); } };

/** panel vybrané komponenty: na telefonu vytáhnout z lišty dole */
const sheet = async (p) => { const b = p.locator('[data-low-toggle][aria-expanded="false"]').locator('visible=true').first(); if (p.kind === 'tel' && (await b.count())) await K.press(p, b); await p.waitForTimeout(500); };

async function pruzina(p, w) {
  const run = (t) => K.run(p, t);
  await run(`nový díl "Rám ${w}"\nkvádr 100 60 10`);
  await run(`nový díl "Deska ${w}"\nkvádr 100 60 8`);
  await run(`nový díl "Pružina ${w}"\npružina 16 stoupání 6 závitů 5 drát 2`);
  await run(`nová sestava "Uzel ${w}"\nvložit "Rám ${w}" ukotvit\nvložit "Deska ${w}" v 0 0 40\nvložit "Pružina ${w}" v 50 30 10`);
  await run(`sestava vazba vzdálenost "Deska ${w}" spodní "Rám ${w}" horní hodnota 30 název "ZDVIH"`);
  const o = await run(`sestava pružina "Pružina ${w}" mezi "Rám ${w}" horní "Deska ${w}" spodní volná 32 tuhost 20`);
  ok(/nastavená poloha – délku drží vazby/.test(o), `${w}: nová pružina řekne, že délku drží vazba`);
  await tree(p);
  const num = p.locator('[data-mate-type="distance"] input').first();
  await num.scrollIntoViewIfNeeded();
  await num.fill('25'); await num.press('Enter');
  const toast = p.getByText(/pružina „Pružina .*: délka 30 → 25 mm/).first();
  await toast.waitFor({ timeout: 8000 });
  const t = await toast.innerText();
  ok(/síla 40 → 140 N \(\+100 N\)/.test(t) && /nastavená poloha – délku drží vazby/.test(t), `${w}: hláška po změně vazby (${t})`);
  await shot(p, `01-${w}-hlaska`);
  // panel pružiny
  await p.locator('aside').getByText(`Pružina ${w}`, { exact: false }).first().click().catch(() => {});
  await K.idle(p);
  await sheet(p);
  const ch = p.locator('[data-asm-spring-change]').first();
  await ch.scrollIntoViewIfNeeded();
  ok(/30 → 25 mm/.test(await ch.innerText()), `${w}: u pružiny zůstane zapsaná poslední změna`);
  ok(await fits(p, '[data-asm-spring-change]'), `${w}: zápis se vejde na šířku`);
  await hit(p, '[data-asm-spring-hold]');
  await p.getByText(/délka 25 mm .*nastavená poloha/).first().waitFor({ timeout: 8000 });
  ok(true, `${w}: tlačítko řekne, co pružinu drží`);
  await shot(p, `02-${w}-pruzina`);
}

async function soukoli(p, w) {
  await K.run(p, `nová sestava "Soukolí ${w}"\nsoukolí čelní m 2 z1 18 z2 36`);
  const row = p.locator('[data-gear-sense]').first();
  await tree(p);
  await p.locator('[data-gear-sense="ok"]').first().waitFor({ timeout: 60000 });
  ok(/proti sobě/.test(await row.innerText()), `${w}: soukolí z průvodce se točí proti sobě`);
  const o = await K.run(p, 'sestava vazba 1 obrátit');
  ok(/smysl otáčení soukolí nesedí/.test(o), `${w}: obrácený smysl příkaz hlásí`);
  await tree(p);
  await p.locator('[data-gear-sense="wrong"]').first().waitFor({ timeout: 20000 });
  ok(await fits(p, '[data-gear-sense]'), `${w}: řádek soukolí se vejde na šířku`);
  await hit(p, '[data-gear-arrows]');
  ok(await p.locator('[data-gear-arrows][aria-pressed="true"]').count() === 1, `${w}: šipky zapnuty`);
  await shot(p, `03-${w}-soukoli-spatne`);
  await hit(p, '[data-gear-fix]');
  await p.locator('[data-gear-sense="ok"]').first().waitFor({ timeout: 20000 });
  ok(true, `${w}: Opravit smysl → sedí`);
  await p.locator('[data-gear-wheels]').first().selectOption('chain');
  await p.locator('[data-gear-sense="ok"]').getByText(/souhlasně/).first().waitFor({ timeout: 20000 });
  ok(true, `${w}: druh řetěz → obě kola souhlasně`);
  await p.locator('[data-gear-wheels]').first().selectOption('external');
  await p.locator('[data-gear-sense="ok"]').getByText(/proti sobě/).first().waitFor({ timeout: 20000 });
  if (w === 'tel') { await p.keyboard.press('Escape'); await p.waitForTimeout(600); }
  await shot(p, `04-${w}-soukoli-sipky`);
}

/** zalomená hřídel, ojnice, čep a píst ve vodítku: poslední souosost uzavírá smyčku (hlášení 8b98baff, 31dc8cf0, fbc56386) */
async function klika(p, w) {
  const bad = (t) => (t.match(/^\s*[✗⚠].*|.*(?:v konfliktu|odporují|konflikt v ).*/gm) || []).join(' | ');
  const n = (x) => `${x} ${w}`;
  for (const t of [
    `nový díl "${n('Rám')}"\nkvádr 100 20 60 v -50 20 -40\ndíra 30 skrz v 0 20 0 osa Y`,
    `nový díl "${n('Klika')}"\nválec 30 40 v 0 0 0 osa Y\nválec 90 15 v 0 -15 0 osa Y\nválec 20 30 v 30 -45 0 osa Y`,
    `nový díl "${n('Ojnice')}"\nkvádr 20 14 120 v -10 0 0\nválec 40 14 osa Y\nválec 30 14 v 0 0 120 osa Y\ndíra 20 skrz v 0 0 0 osa Y\ndíra 12 skrz v 0 0 120 osa Y`,
    `nový díl "${n('Čep')}"\nválec 12 40 v 0 -20 0 osa Y`,
    `nový díl "${n('Píst')}"\nválec 50 50 v 0 0 -20\nkvádr 40 16 45 v -20 -8 -25 odebrat\ndíra 12 skrz v 0 -25 0 osa Y`,
    `nový díl "${n('Válec')}"\ntrubka 70 50 120`,
    `nová sestava "${n('Mechanismus')}"\nvložit "${n('Rám')}" v 0 0 0 ukotvit\nvložit "${n('Válec')}" v 0 -32 100 ukotvit\nvložit "${n('Klika')}" v 0 15 0\nvložit "${n('Ojnice')}" v 60 -38 40\nvložit "${n('Čep')}" v 70 -32 160\nvložit "${n('Píst')}" v 90 -32 170`,
    `sestava vazba souosost "${n('Klika')}" Ø30 "${n('Rám')}" Ø30\nsestava vazba souosost "${n('Ojnice')}" Ø20 "${n('Klika')}" Ø20\nsestava vazba souosost "${n('Čep')}" Ø12 "${n('Ojnice')}" Ø12\nsestava vazba souosost "${n('Píst')}" Ø12 "${n('Čep')}" Ø12\nsestava vazba souosost "${n('Píst')}" Ø50 "${n('Válec')}" Ø50 název "VEDENÍ"\nsestava vazba 5 potlačit`,
  ]) await K.run(p, t);
  await tree(p);
  const row = p.locator('[data-mate-type="concentric"]').filter({ hasText: 'VEDENÍ' }).first();
  await row.scrollIntoViewIfNeeded();
  if (w === 'pc') await row.hover();
  await K.press(p, row.getByTitle('Zapnout'));
  await p.waitForFunction(() => { const l = [...document.querySelectorAll('[data-mate-type="concentric"]')]; return l.length === 5 && l.every((x) => x.dataset.mateStatus === 'ok'); }, null, { timeout: 20000 }).catch(() => {});
  const st = await p.locator('[data-mate-type="concentric"]').evaluateAll((l) => l.map((x) => x.dataset.mateStatus));
  ok(st.length === 5 && st.every((x) => x === 'ok'), `${w}: zapnutá souosost pístu a válce mechanismus složí (${st.join(', ')})`);
  await shot(p, `09-${w}-klika-slozena`);
  const o = await K.run(p, `pohyb motor rotační "${n('Klika')}" 0..360\npohyb kroky 24 čas 2\npohyb kolize spojitě\npohyb spustit`);
  ok(!bad(o) && /Pohybová studie: motorů 1 · kroků 24/.test(o), `${w}: otáčka kliky bez rozporu vazeb ${bad(o)}`);
  ok(/olize/.test(o) && !/clash\.uncertain|nepotvrzen|neprokáz|neověřen[áý] úsek/i.test(o), `${w}: spojitá kontrola kolizí celou otáčku dokáže (${(o.match(/.*olize.*/g) || []).join(' | ').slice(0, 300)})`);
  const d = await K.run(p, `pohyb smazat\npohyb dynamika čas 0,25 krok 0,00025 gravitace -Z tlumení 0 odraz 0 snímky 100 kolize vyp`);
  ok(!bad(d), `${w}: dynamika zadaná ${bad(d)}`);
  await K.run(p, 'pohyb panel plovoucí').catch(() => {});
  await hit(p, '[data-motion-run]');
  await K.idle(p);
  const z = await K.run(p, 'pohyb spustit');
  const drift = Number((z.match(/Kontrola energie: odchylka ([\d,]+) %/) || [])[1]?.replace(',', '.'));
  ok(!bad(z) && drift < 0.1 && /Kontrola energie/.test(z), `${w}: pád pístu bez rozporu a bez úletu energie (${drift} %) ${bad(z)}`);
  await shot(p, `10-${w}-klika-dynamika`);
}

async function overeni(p, w) {
  await K.run(p, `nový díl "Stojan ${w}"\nkvádr 100 60 10\nnový díl "Beran ${w}"\nkvádr 100 60 8\nnová sestava "Lis ${w}"\nvložit "Stojan ${w}" ukotvit\nvložit "Beran ${w}" v 0 0 60`);
  const o = await K.run(p, `sestava vazba vzdálenost "Beran ${w}" spodní "Stojan ${w}" horní hodnota 50 název "ZDVIH"\npohyb motor lineární vazba "ZDVIH" 50..20 kroky 6 čas 1`);
  ok(/NEOVĚŘENO – zadej, co má vyjít/.test(o), `${w}: spočítaný pohyb bez kritéria je neověřený`);
  await K.run(p, 'pohyb panel plovoucí').catch(() => {});
  const panel = p.locator('[data-motion-check]').first();
  await panel.waitFor({ timeout: 20000 });
  await panel.scrollIntoViewIfNeeded();
  ok((await panel.getAttribute('data-motion-check')) === 'unchecked', `${w}: panel ukazuje neověřeno`);
  await p.locator('[data-motion-check-value]').first().fill('50-20');
  await hit(p, '[data-motion-check-add]');
  await p.locator('[data-motion-check-item]').first().waitFor({ timeout: 20000 });
  await hit(p, '[data-motion-check-run]');
  await p.locator('[data-motion-physics="ok"]').first().waitFor({ timeout: 40000 });
  await p.locator('[data-motion-check-line]').first().waitFor({ timeout: 20000 });
  const t = (await p.locator('[data-motion-check-line]').allInnerTexts()).join(' ');
  ok(/zdvih 30 mm \(má být 30 mm ±0,1\)/.test(t) && /chyba vazeb 0/.test(t), `${w}: zdvih 30 mm ověřen (${t})`);
  ok(await fits(p, '[data-motion-check]'), `${w}: ověření se vejde na šířku`);
  await panel.scrollIntoViewIfNeeded();
  const kryje = await p.evaluate(() => {
    const h = document.querySelector('[data-motion-hud]')?.getBoundingClientRect();
    const k = document.querySelector('[data-motion-check]')?.closest('[data-bottom-sheet], .cad-okno, [data-okno-panel]')?.getBoundingClientRect();
    return h && k ? h.left < k.right && h.right > k.left && h.top < k.bottom - 1 && h.bottom > k.top + 1 : `chybí ${!h ? 'popisek' : 'panel'}`;
  });
  ok(kryje === false, `${w}: popisek polohy nezakrývá panel studie (${kryje})`);
  await shot(p, `07-${w}-overeno`);
  // špatné kritérium → nevyhovuje
  await p.locator('[data-motion-check-value]').first().fill('45');
  await hit(p, '[data-motion-check-add]');
  await p.locator('[data-motion-physics="unchecked"]').first().waitFor({ timeout: 20000 });
  await hit(p, '[data-motion-check-run]');
  await p.locator('[data-motion-physics="fail"]').first().waitFor({ timeout: 40000 });
  ok(true, `${w}: zdvih 45 mm nevyhovuje`);
  await panel.scrollIntoViewIfNeeded();
  await shot(p, `08-${w}-nevyhovuje`);
  await hit(p, '[data-motion-check-del]');
  await p.locator('[data-motion-check-item]').first().waitFor({ state: 'detached', timeout: 20000 });
  ok(true, `${w}: kritérium smazáno`);
}

async function retez(p, w) {
  await K.run(p, `nová sestava "Řetězový převod ${w}"\nsoukolí řetězové 08B z1 17 z2 17 a 273.05 uložení`);
  await tree(p);
  const txt = () => p.locator('[data-chain-text]').allInnerTexts().then((a) => a.join(' '));
  await p.locator('[data-chain-row="off"]').first().waitFor({ timeout: 60000 });
  await hit(p, '[data-chain-make]');
  await p.locator('[data-chain-row="on"] [data-chain-text]').first().waitFor({ timeout: 90000 });
  // 2 · 273,05 / 12,7 + 17 = 60 článků, přebytek 0
  ok(/60 článků/.test(await txt()), `${w}: řetěz má 60 článků (${await txt()})`);
  ok(await fits(p, '[data-chain-row]'), `${w}: řádek řetězu se vejde na šířku`);
  await shot(p, `05-${w}-retez-strom`);
  await p.locator('[data-chain-count]').first().fill('2*31');
  await hit(p, '[data-chain-make]');
  await p.locator('[data-chain-text]').getByText(/62 článků/).first().waitFor({ timeout: 90000 });
  ok(/25,4 mm/.test(await txt()), `${w}: dva články navíc = přebytek 25,4 mm (${await txt()})`);
  await p.locator('[data-chain-count]').first().fill('60');
  await hit(p, '[data-chain-make]');
  await p.locator('[data-chain-text]').getByText(/60 článků/).first().waitFor({ timeout: 90000 });
  await p.locator('[data-asm-counts]').first().waitFor({ timeout: 20000 });
  await p.getByText('Stavím komponenty…').first().waitFor({ state: 'detached', timeout: 90000 });
  await p.waitForTimeout(1500);
  ok(!(await p.getByText(/Stav vazeb neplatí/).count()), `${w}: vazby po založení řetězu sedí`);
  if (w === 'tel') { await p.keyboard.press('Escape'); await p.waitForTimeout(600); }
  await shot(p, `06-${w}-retez-3d`);
  const o = await K.run(p, 'pohyb motor rotační "Malé kolo 08B z17" 0..180 kroky 6 čas 1');
  ok(/107,9\d? mm/.test(o), `${w}: za půl otáčky řetěz ujede 107,95 mm (${(o.match(/.*řetěz.*/i) || [''])[0]})`);
  await K.run(p, 'pohyb smazat\npohyb zavřít');
  await tree(p);
  await hit(p, '[data-chain-remove]');
  await p.locator('[data-chain-row="off"]').first().waitFor({ timeout: 30000 });
  ok(true, `${w}: Smazat řetěz`);
}

// vlastní kola (ne z tabulky) a hladký řemen: druh, rozměr, průměr z tvaru, zadaná délka, kolize v pohybu se zarážkou
async function remen(p, w) {
  await K.run(p, `nový díl "Buben A ${w}"\ntrubka 120 20 60\nnový díl "Buben B ${w}"\ntrubka 240 20 60\nnový díl "Rám ${w}"\nválec 20 70 v 0 0 -10\nválec 20 70 v 500 0 -10\nkvádr 540 40 10 v -20 -20 -20\nnový díl "Zarážka ${w}"\nkvádr 10 10 80\nnová sestava "Řemenový převod ${w}"\nvložit "Rám ${w}" v 0 0 0 ukotvit\nvložit "Buben A ${w}" v 0 0 0\nvložit "Buben B ${w}" v 500 0 0\nvložit "Zarážka ${w}" v 250 85 -10\nsestava vazba závěs #2 Ø20 #1 F7\nsestava vazba závěs #3 Ø20 #1 F10\nsestava vazba ozubení #2 Ø20 #3 Ø20 poměr 1,9756 druh řemen`);
  await tree(p);
  const txt = () => p.locator('[data-chain-text]').allInnerTexts().then((a) => a.join(' '));
  await p.locator('[data-chain-row="off"]').first().waitFor({ timeout: 60000 });
  ok((await p.locator('[data-chain-kind]').first().inputValue()) === 'flat', `${w}: vlastní kola – nabídne se plochý řemen`);
  await p.locator('[data-chain-profile]').first().fill('50x3');
  ok(await fits(p, '[data-chain-row]'), `${w}: řádek řemene se vejde na šířku`);
  await hit(p, '[data-chain-make]');
  await p.locator('[data-chain-row="on"] [data-chain-text]').first().waitFor({ timeout: 90000 });
  // 2·500·cos β + π·180 + 2β·60, β = asin(60/500) → 1572,7 mm
  ok(/vnitřní délka 1[  ]?572,7\d? mm/.test(await txt()), `${w}: délka řemene podle dráhy (${await txt()})`);
  ok(!/⚠/.test(await txt()), `${w}: převod sedí s průměry`);
  await shot(p, `12-${w}-remen`);
  await p.locator('[data-chain-length]').first().fill('1600');
  await hit(p, '[data-chain-make]');
  await p.locator('[data-chain-text]').getByText(/posuň/).first().waitFor({ timeout: 90000 });
  ok(/27,2\d? mm větší/.test(await txt()), `${w}: zadaná délka řekne přebytek a posun osy (${await txt()})`);
  const o = await K.run(p, 'pohyb motor rotační #2 0..90 kroky 4\npohyb kolize');
  ok(/„Plochý řemen[^“]*“ × „Zarážka|„Zarážka[^“]*“ × „Plochý řemen/.test(o), `${w}: kolize řemene se zarážkou v pohybu (${(o.match(/.*Zarážka.*mm³.*/) || [''])[0].slice(0, 200)})`);
  await K.run(p, 'pohyb smazat\npohyb zavřít');
  await tree(p);
  await p.locator('[data-chain-kind]').first().selectOption('v');
  await p.locator('[data-chain-wheel="a"]').first().fill('115');
  await p.locator('[data-chain-wheel="b"]').first().fill('2*115');
  await hit(p, '[data-chain-make]');
  await p.locator('[data-chain-text]').getByText(/klínový řemen SPA/).first().waitFor({ timeout: 90000 });
  ok(/výpočtová délka/.test(await txt()), `${w}: klínový řemen místo plochého (${await txt()})`);
  await shot(p, `13-${w}-klinovy`);
}

(async () => {
  for (const w of ['pc', 'tel']) for (const [n, fn] of [['pruzina', pruzina], ['soukoli', soukoli], ['retez', retez], ['remen', remen], ['overeni', overeni], ['klika', klika]]) {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(`${w}-${n}`)) continue;
    const b = await K.chromium.launch({ args: K.GL });
    const p = await K.openCad(b, w);
    await step(`${w}-${n}`, p, () => fn(p, w));
    ok(!p.errs.length, `${w}-${n}: stránka bez chyb ${p.errs.join(' | ')}`);
    await b.close();
  }
})();
