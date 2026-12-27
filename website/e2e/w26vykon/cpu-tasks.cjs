// Čas procesoru v úlohách hlavního vlákna stránky (stopa prohlížeče). Skutečný čas úlohy roste i tím, že procesor zrovna dělá něco
// jiného (pomocná jádra CADu, soused na stroji GitHubu), čas procesoru jen tím, co počítá sám program.
// Co neukáže: čekání na vykreslení. To hlídá kontrola „kreslí se stranou“ ve zkoušce odezvy.
async function cpuTasks(browser, page) {
  const cdp = await browser.newBrowserCDPSession();
  const ev = [];
  const names = new Map();
  cdp.on('Tracing.dataCollected', (e) => { for (const x of e.value) if (x.name === 'thread_name') names.set(`${x.pid}:${x.tid}`, x.args.name); else if (/^mn-cpu-/.test(x.name) || (x.ph === 'X' && /RunTask$/.test(x.name) && x.dur >= 20000)) ev.push(x); });
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['toplevel', 'blink.user_timing'], excludedCategories: ['*'] }, transferMode: 'ReportEvents' });
  let n = 0;
  return {
    /** značka v čase stránky */
    mark: async () => { const name = `mn-cpu-${n++}`; await page.evaluate((s) => performance.mark(s), name); return name; },
    /** konec stopy → funkce (od, do) → { cpu, wall, n } nejdelší úlohy podle času procesoru a podle skutečného času */
    stop: async () => {
      const end = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
      await cdp.send('Tracing.end');
      await end;
      await cdp.detach();
      const at = (name) => ev.find((x) => x.name === name);
      return (a, b) => {
        const [x, y] = [at(a), at(b)];
        if (!x || !y) return null;
        const t = ev.filter((e) => e.ph === 'X' && /RunTask$/.test(e.name) && e.pid === x.pid && names.get(`${e.pid}:${e.tid}`) === 'CrRendererMain' && e.ts + e.dur >= x.ts && e.ts <= y.ts);
        const top = (k) => Math.round(t.reduce((m, e) => Math.max(m, e[k] || 0), 0) / 1000);
        const w = t.reduce((m, e) => (!m || e.dur > m.dur ? e : m), null);
        return { cpu: top('tdur'), wall: top('dur'), wallCpu: Math.round((w?.tdur || 0) / 1000), n: t.length, clock: t.some((e) => e.tdur > 0) };
      };
    },
  };
}
module.exports = { cpuTasks };
