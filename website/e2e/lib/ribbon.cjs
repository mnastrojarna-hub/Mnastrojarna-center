// Playwright pro e2e CADu po vlně 26 (UI26-07): podobné příkazy sdílejí jedno tlačítko a varianty jsou v jeho nabídce.
// Dosavadní scénáře míří na `[data-ribbon] [data-tip-id="<příkaz>"]`; je-li příkaz schovaný ve variantách, nabídka se tu nejdřív
// rozbalí šipkou (stejně jako to udělá člověk) a klikne se na položku. Chování jinak nemění.
//   const { chromium } = require('./lib/ribbon.cjs');
require('./slozka.cjs');
const pw = require('playwright');

const ID = /\[data-ribbon\]\s*\[data-tip-id="([^"]+)"\]/;

/** Otevře skupinu, ve které je příkaz `id`; vrátí false, když na liště žádná taková není. */
async function openVariants(p, id) {
  const key = await p.evaluate((id) => {
    if (document.querySelector(`[data-ribbon] [data-tip-id="${id}"]`)) return null;
    if (/^snap-/.test(id) && document.querySelector('[data-ribbon] [data-tip-id="var-snaps"]')) return 'var-snaps';
    for (const f of document.querySelectorAll('[data-ribbon] [data-variants]')) if ((f.getAttribute('data-variant-ids') ?? '').split(' ').some((x) => x === id || x.startsWith(id + '/') || x.endsWith('/' + id))) return f.getAttribute('data-variants');
    return null;
  }, id);
  if (!key) return false;
  if (!(await p.locator(`[data-cad-menu] [data-variant]`).count())) await p.locator(key === 'var-snaps' ? '[data-ribbon] [data-tip-id="var-snaps"] button' : `[data-variants-open="${key}"]`).click();
  await p.waitForSelector('[data-cad-menu] [data-variant]');
  return true;
}
/** Klikne na příkaz pásu, ať je na tlačítku, nebo ve variantách. */
async function ribbonClick(p, id) {
  if (await openVariants(p, id)) await p.locator(`[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`).first().click();
  else await p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first().click();
}

/** V prohlížeči: `await window.__rib("Popisek")` = tlačítko pásu; je-li příkaz ve variantách, rozbalí jeho skupinu a vrátí položku. */
const PAGE = () => {
  const name = (x) => (x.getAttribute('aria-label') || x.innerText).split('\n')[0].replace('▼', '').trim();
  const find = (s, l) => [...document.querySelectorAll(s)].find((x) => name(x) === l);
  const tick = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__ribClose = async () => { if (document.querySelector('[data-cad-menu] [data-variant]')) { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await tick(60); } };
  /** popisky všech příkazů pásu včetně variant */
  window.__ribLabels = async () => {
    const all = [...document.querySelectorAll('[data-ribbon] button')].map(name);
    for (const o of document.querySelectorAll('[data-ribbon] [data-variants-open]')) { o.click(); await tick(80); all.push(...[...document.querySelectorAll('[data-cad-menu] button, [data-cad-menu] p')].map(name)); await window.__ribClose(); }
    return all;
  };
  window.__rib = async (l) => {
    let b = find('[data-ribbon] button', l) || find('[data-cad-menu] button[data-variant]', l);
    if (b) return b;
    const top = [...document.querySelectorAll('[data-ribbon]')].filter((r) => { const q = r.getBoundingClientRect(); return r.contains(document.elementFromPoint(q.left + q.width / 2, q.top + 8)); });
    for (const o of (top.length ? top : [document]).flatMap((r) => [...r.querySelectorAll('[data-variants-open], [data-tip-id^="var-"] button')])) {
      await window.__ribClose();
      o.click();
      await tick(80);
      b = find('[data-cad-menu] button', l);
      if (b) return b;
      // příkaz s vlastní nabídkou je ve skupině nadpisem svých položek – ty už jsou rozbalené
      if ([...document.querySelectorAll('[data-cad-menu] p')].some((x) => x.textContent.trim() === l)) return { disabled: false, className: '', click() {} };
    }
    await window.__ribClose();
    return undefined;
  };
};

// (jen v pásu, který je vidět – ne pod oknem nebo plochou 2D výkresu)
/** Obecný výběr v pásu (podle popisku, aria-label…), který na liště není: totéž ve variantách. */
async function inVariants(loc) {
  const p = loc.page();
  const esc = async () => ((await p.locator('[data-cad-menu]').count()) ? p.keyboard.press('Escape') : null); // bez nabídky by Esc zrušil výběr
  const sel = loc._selector.startsWith('[data-cad-menu]') ? loc._selector : loc._selector.startsWith('[data-draft-workspace] >> ') ? loc._selector.replace('[data-draft-workspace]', '[data-cad-menu]') : loc._selector.includes('[data-ribbon]') ? loc._selector.replace('[data-draft-workspace] ', '').replace('[data-ribbon]', '[data-cad-menu]') : `[data-cad-menu] >> ${loc._selector}`;
  for (const key of await p.locator('[data-ribbon] [data-variants-open]').evaluateAll((l) => l.filter((x) => { x.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map((x) => x.getAttribute('data-variants-open')))) {
    await esc();
    if (!(await p.locator(`[data-variants-open="${key}"]`).click({ timeout: 1500 }).then(() => true, () => false))) return null;
    await p.waitForTimeout(80);
    if (await p.locator(sel).count()) return p.locator(sel).first();
    // hledá se tlačítko, které mělo vlastní nabídku: ve skupině je nadpisem svých položek a ty už jsou rozbalené
    const nm = /name=(\/(.*)\/|"([^"]*)")[a-z]*\]/.exec(loc._selector);
    if (nm) {
      const re = nm[2] ? new RegExp(nm[2]) : null;
      if ((await p.locator('[data-cad-menu] p').allTextContents()).some((t) => (re ? re.test(t.trim()) : t.trim() === nm[3]))) return 'heading';
    }
  }
  await esc();
  return null;
}

let patched = false;
function patch(loc) {
  if (patched) return;
  patched = true;
  const proto = Object.getPrototypeOf(loc);
  const waitFor = proto.waitFor; // původní čekání – obalené by tady volalo samo sebe donekonečna
  for (const m of ['click', 'tap', 'hover', 'isVisible', 'isDisabled', 'isEnabled', 'textContent', 'innerText', 'getAttribute', 'boundingBox', 'waitFor']) {
    const orig = proto[m];
    proto[m] = async function (...a) {
      // úvodní stránka (vlna 26) kryje lištu: starší scénář klikal hned na lištu – zavře se klávesou Esc, jako to udělá člověk
      if ((m === 'click' || m === 'tap') && (await this.page().locator('[data-start-screen]').count()) && (await this.count()) && !(await this.first().evaluate((el) => !!el.closest('[data-start-screen], [data-modal-backdrop], [role="dialog"]')).catch(() => true))) {
        await this.page().evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await this.page().keyboard.press('Escape');
        await this.page().locator('[data-start-screen]').first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
      }
      const id = ID.exec(this._selector ?? '')?.[1];
      if (id && (await openVariants(this.page(), id).catch(() => false))) {
        const menu = this.page().locator(`[data-cad-menu] [data-tip-id="${id}"] button`).first();
        // příkaz, který míval vlastní nabídku, ji má rozbalenou rovnou ve skupině
        if (!(await menu.count())) return m === 'click' || m === 'tap' || m === 'waitFor' ? undefined : orig.apply(this.page().locator(`[data-cad-menu] [data-variant^="${id}/"]`).first(), a);
        const r = await orig.apply(menu, a);
        if (!['click', 'tap', 'hover', 'boundingBox'].includes(m)) await this.page().keyboard.press('Escape');
        return r;
      }
      if (id && m === 'boundingBox') {
        // pás je od vlny 26 posuvný a dojíždí plynule: poloha platí, až když se tlačítko přestane hýbat
        await this.evaluate((el) => el.scrollIntoView({ block: 'nearest', inline: 'center' }), undefined, { timeout: 3000 }).catch(() => {}); // na střed: kraj pásu kryje šipka
        let r = await orig.apply(this, a);
        for (let i = 0; i < 20; i++) {
          await this.page().waitForTimeout(80);
          const n = await orig.apply(this, a);
          if (r && n && Math.abs(r.x - n.x) < 0.5 && Math.abs(r.y - n.y) < 0.5) return n;
          r = n;
        }
        return r;
      }
      if (!id && ['click', 'tap', 'hover', 'isDisabled', ...(/^button >>/.test(this._selector ?? '') ? ['waitFor'] : [])].includes(m) && /^((?:\[data-draft-workspace\] >> )internal:role=button|(?:\[data-draft-workspace\] )?\[data-ribbon\] ?(?! *\[data-variants-open)\S|\[data-cad-menu\]|internal:role=button|button >> internal:has-text)/.test(this._selector ?? '')) {
        await waitFor.call(this, { state: 'attached', timeout: 1500 }).catch(() => {});
        const v = (await this.count()) ? null : await inVariants(this);
        if (v === 'heading') return m === 'isDisabled' ? false : undefined;
        if (v) return orig.apply(v, a);
      }
      return orig.apply(this, a);
    };
  }
}
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await launch(...a);
  for (const m of ['newPage', 'newContext']) {
    const orig = b[m].bind(b);
    b[m] = async (...x) => {
      const r = await orig(...x);
      await r.addInitScript(PAGE);
      if (m === 'newPage') patch(r.locator('body'));
      else r.on('page', (p) => patch(p.locator('body')));
      return r;
    };
  }
  return b;
};
module.exports = { ...pw, chromium: pw.chromium, openVariants, ribbonClick };
