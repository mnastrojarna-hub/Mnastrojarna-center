// Playwright pro e2e CADu po vlně 26 (UI26-07): podobné příkazy sdílejí jedno tlačítko a varianty jsou v jeho nabídce.
// Dosavadní scénáře míří na `[data-ribbon] [data-tip-id="<příkaz>"]`; je-li příkaz schovaný ve variantách, nabídka se tu nejdřív
// rozbalí šipkou (stejně jako to udělá člověk) a klikne se na položku. Chování jinak nemění.
//   const { chromium } = require('./lib/ribbon.cjs');
const pw = require('playwright');

const ID = /\[data-ribbon\]\s*\[data-tip-id="([^"]+)"\]/;

/** Otevře skupinu, ve které je příkaz `id`; vrátí false, když na liště žádná taková není. */
async function openVariants(p, id) {
  const key = await p.evaluate((id) => {
    if (document.querySelector(`[data-ribbon] [data-tip-id="${id}"]`)) return null;
    for (const f of document.querySelectorAll('[data-ribbon] [data-variants]')) if ((f.getAttribute('data-variant-ids') ?? '').split(' ').some((x) => x === id || x.startsWith(id + '/') || x.endsWith('/' + id))) return f.getAttribute('data-variants');
    return null;
  }, id);
  if (!key) return false;
  if (!(await p.locator(`[data-cad-menu] [data-variant]`).count())) await p.locator(`[data-variants-open="${key}"]`).click();
  await p.waitForSelector('[data-cad-menu] [data-variant]');
  return true;
}
/** Klikne na příkaz pásu, ať je na tlačítku, nebo ve variantách. */
async function ribbonClick(p, id) {
  if (await openVariants(p, id)) await p.locator(`[data-cad-menu] [data-variant="${id}"], [data-cad-menu] [data-variant$="/${id}"]`).first().click();
  else await p.locator(`[data-ribbon] [data-tip-id="${id}"] button`).first().click();
}

let patched = false;
function patch(loc) {
  if (patched) return;
  patched = true;
  const proto = Object.getPrototypeOf(loc);
  for (const m of ['click', 'tap', 'hover', 'isVisible', 'isDisabled', 'isEnabled', 'textContent', 'innerText', 'waitFor']) {
    const orig = proto[m];
    proto[m] = async function (...a) {
      const id = ID.exec(this._selector ?? '')?.[1];
      if (id && (await openVariants(this.page(), id).catch(() => false))) {
        const menu = this.page().locator(`[data-cad-menu] [data-tip-id="${id}"] button`).first();
        // příkaz, který míval vlastní nabídku, ji má rozbalenou rovnou ve skupině
        if (!(await menu.count())) return m === 'click' || m === 'tap' || m === 'waitFor' ? undefined : orig.apply(this.page().locator(`[data-cad-menu] [data-variant^="${id}/"]`).first(), a);
        const r = await orig.apply(menu, a);
        if (!['click', 'tap', 'hover'].includes(m)) await this.page().keyboard.press('Escape');
        return r;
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
      if (m === 'newPage') patch(r.locator('body'));
      else r.on('page', (p) => patch(p.locator('body')));
      return r;
    };
  }
  return b;
};
module.exports = { ...pw, chromium: pw.chromium, openVariants, ribbonClick };
