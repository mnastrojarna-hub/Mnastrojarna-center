// Vlna 26 (kap. 5): společné měření výkonových zkoušek – paměť prohlížeče, čas procesoru hlavního vlákna, porovnání s minulým měřením.
const fs = require('fs');

/** paměť všech procesů prohlížeče s daným profilem (MB, PSS = sdílená paměť jen jednou) */
function browserMB(mark) {
  const par = new Map();
  const roots = [];
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      par.set(d, (fs.readFileSync(`/proc/${d}/status`, 'latin1').match(/^PPid:\s+(\d+)/m) || [0, '0'])[1]);
      if (fs.readFileSync(`/proc/${d}/cmdline`, 'latin1').includes(mark)) roots.push(d);
    } catch { /* proces mezitím skončil */ }
  }
  const mine = (d) => { for (let x = d, n = 0; x && n < 20; x = par.get(x), n++) if (roots.includes(x)) return true; return false; };
  let kb = 0;
  for (const d of par.keys()) {
    if (!mine(d)) continue;
    try { kb += Number((fs.readFileSync(`/proc/${d}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+)/m) || [0, 0])[1]); } catch { /* skončil */ }
  }
  return Math.round(kb / 1024);
}

/**
 * Úlohy hlavního vlákna stránky podle času PROCESORU (ne podle hodin). V headless prohlížeči bez grafické karty hlavní vlákno
 * po každém snímku čeká na softwarové vykreslení (GLES2::ReadPixels) – na vytíženém stroji i sekundy, přestože samo pracuje
 * pár milisekund. Skutečná karta takhle nečeká, práce MNCADu je tedy `cpu`, celková doba `wall`.
 */
async function traceMain(browser) {
  const c = await browser.newBrowserCDPSession();
  const names = new Map();
  const tasks = [];
  c.on('Tracing.dataCollected', (e) => {
    for (const x of e.value) {
      if (x.name === 'thread_name') names.set(`${x.pid}:${x.tid}`, x.args.name);
      else if (x.ph === 'X' && x.dur > 20000 && /RunTask/.test(x.name)) tasks.push({ th: `${x.pid}:${x.tid}`, wall: x.dur / 1000, cpu: (x.tdur || 0) / 1000 });
    }
  });
  await c.send('Tracing.start', { traceConfig: { includedCategories: ['toplevel'] }, transferMode: 'ReportEvents' });
  return async () => {
    const end = new Promise((r) => c.once('Tracing.tracingComplete', r));
    await c.send('Tracing.end');
    await end;
    const l = tasks.filter((t) => names.get(t.th) === 'CrRendererMain');
    const max = (k) => Math.round(l.reduce((m, t) => Math.max(m, t[k]), 0));
    return { cpu: max('cpu'), wall: max('wall'), count: l.length };
  };
}

/** rychlost stroje právě teď (ms pevné úlohy) – měření z různě vytíženého stroje se porovnávají přepočtená */
function machineMs() {
  const run = () => { const t = process.hrtime.bigint(); let x = 1; for (let i = 0; i < 6e7; i++) x = (x * 1103515245 + 12345) | 0; return Number(process.hrtime.bigint() - t) / 1e6 + (x & 0); };
  return Math.round(Math.min(run(), run(), run()));
}

/** hodnoty horší než v souboru `base` o víc než 20 % (časy přepočtené na rychlost stroje); prázdné = v pořádku */
function regressions(now, base, keys, tol = 0.2) {
  const bad = [];
  const k = now.machineMs && base.machineMs ? now.machineMs / base.machineMs : 1;
  for (const key of keys) {
    const a = now[key];
    const b = base[key];
    if (!(a > 0) || !(b > 0)) continue;
    const up = /fps/i.test(key); // víc snímků = lépe
    const lim = up ? (b / k) * (1 - tol) : (/Ms$/.test(key) ? b * k : b) * (1 + tol);
    if (up ? a < lim : a > lim) bad.push(`${key} ${a} (minule ${b}, mez ${Math.round(lim * 10) / 10})`);
  }
  return bad;
}

module.exports = { browserMB, traceMain, machineMs, regressions };
