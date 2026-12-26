// Vlna 26 (R26) – společné kroky zkoušek rodiny souborů: start bez sítě, syntetická sestava se dvěma podsestavami, náhradní
// přístup k souborům (File System Access API) v paměti stránky – skutečný systémový dialog automatizace otevřít neumí.
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const ASM = ['nový díl "Deska"', 'kvádr 80 60 15', 'díra 20 skrz v 40 30', 'materiál 1.0570',
  'nový díl "Pouzdro"', 'válec 20 25', 'díra 12 skrz v 0 0', 'materiál 1.2842',
  'nový díl "Kolík"', 'válec 12 40', 'materiál 1.2842',
  'nová sestava "Spodek"', 'vložit "Deska" ukotvit', 'vložit "Pouzdro" v 40 30 0',
  'nová sestava "Vršek"', 'vložit "Kolík" ukotvit',
  'nová sestava "Přípravek"', 'vložit "Spodek" ukotvit', 'vložit "Vršek" v 40 30 20'].join('\n');

/** soubory v paměti stránky: showSaveFilePicker vrátí soubor pod navrženým názvem; __files = obsah, __perm = povolení */
const FAKE_FS = () => {
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
  const files = (window.__files = {});
  window.__perm = 'granted';
  window.__writes = [];
  let clock = Date.now();
  const handleOf = (name) => ({
    kind: 'file', name,
    getFile: async () => { const f = files[name]; if (!f) throw new DOMException('gone', 'NotFoundError'); return new File([f.data], name, { lastModified: f.mtime }); },
    createWritable: async () => { let buf = []; return { write: async (d) => { buf.push(d); }, close: async () => { files[name] = { data: new Blob(buf), mtime: (clock += 1000) }; window.__writes.push(name); } }; },
    queryPermission: async () => window.__perm,
    requestPermission: async () => window.__perm,
  });
  window.showSaveFilePicker = async (o) => { const n = o.suggestedName; if (!files[n]) files[n] = { data: new Blob([]), mtime: (clock += 1000) }; return handleOf(n); };
  /** jiný program přepsal soubor */
  window.__touch = (n, text) => { files[n] = { data: text === undefined ? files[n].data : new Blob([text]), mtime: (clock += 5000) }; };
};

async function openCad(b, base, opts = {}) {
  const { fs, ...ctxOpts } = opts;
  const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, ...ctxOpts });
  await ctx.addInitScript((u) => { try { localStorage.setItem('mncad.report.url', u); } catch {} }, `${base}/__mncad_report`);
  if (fs) await ctx.addInitScript(FAKE_FS);
  await ctx.route('**/__mncad_report', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":null}' }));
  await ctx.route((u) => !(u.hostname === '127.0.0.1' || u.hostname === 'localhost'), (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 300)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.goto(base + '/cad', { waitUntil: 'networkidle', timeout: 300000 });
  const cont = p.getByText(/Pokračovat v práci/).first();
  await cont.waitFor({ state: 'visible', timeout: 15000 }).then(() => cont.click(), () => {});
  await p.waitForFunction(() => !!window.mncad && !/Načítám (CAD )?jádro/.test(document.body.innerText), null, { timeout: 240000 });
  await p.waitForTimeout(1200);
  if (await cont.isVisible().catch(() => false)) await cont.click();
  return p;
}
const run = async (p, t) => {
  const l = String(await p.evaluate((x) => window.mncad.run(x), t));
  await p.waitForFunction(() => !window.mncad.progress(), null, { timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(400);
  return l;
};
const settle = async (p) => {
  await p.waitForSelector('[data-drawing-workspace]', { timeout: 120000 });
  await p.waitForFunction(() => !!document.querySelector('[data-sheet] svg text') && !/Promítám pohledy/.test(document.querySelector('[data-drawing-workspace]').innerText), null, { timeout: 120000 });
  await p.waitForTimeout(1500);
};
/** co je v horní řadě a v pruhu: karty [název, zanoření, aktivní], členové id → stav */
const state = (p) => p.evaluate(() => ({
  cards: [...document.querySelectorAll('[data-card]')].map((e) => [e.dataset.card, +e.dataset.depth, e.getAttribute('aria-selected') === 'true']),
  members: Object.fromEntries([...document.querySelectorAll('[data-member]')].map((e) => [e.dataset.member, e.dataset.state])),
  view: document.querySelector('[data-member][aria-current]')?.dataset.member,
  path: [...document.querySelectorAll('[data-crumb]')].map((e) => e.dataset.crumb),
}));
module.exports = { GL, PHONE, ASM, openCad, run, settle, state };
