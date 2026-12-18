// E2E vlna 25 kolo 16b (stopa r24y): hák Stop kitu tak, jak ho stahuje agent z veřejného webu.
//  - /cad/agent-kit/claude/hooks/mncad-stop.mjs už nemá díru „lam = podřetězec zprávy → odpověď = přepis“: stažený hák
//    (turnOf) při přepisu = zpráva a last_assistant_message „ok“ / „Stav: HOTOVO“ hlásí nesoulad a kontroluje přepis I lam;
//  - shoda (lam = zpráva) a prázdný lam projdou bez nesouladu;
//  - stránka /cad se načte bez chyb stránky.
// Syntetická data, žádná síť mimo místní server. Spuštění:
//   E2E_BASE=http://localhost:4061 node e2e/cad-w25-r24y16.e2e.cjs <složka>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const S = (process.argv[2] || '/tmp/e2e').replace(/\/?$/, '/');
fs.mkdirSync(S, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const BASE = process.env.E2E_BASE || 'http://localhost:4061';

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route((u) => !u.href.startsWith(BASE), (r) => r.abort());
  const get = async (rel) => { const r = await p.request.get(BASE + rel); return { st: r.status(), t: await r.text() }; };

  // stažený kit: hák Stop a hák PreToolUse (import ./mncad-guard.mjs) do dočasné složky
  const dir = path.join(S, 'kit'); fs.mkdirSync(dir, { recursive: true });
  for (const f of ['mncad-stop.mjs', 'mncad-guard.mjs']) {
    const r = await get('/cad/agent-kit/claude/hooks/' + f);
    ok(r.st === 200, `veřejný ${f} (${r.st})`);
    fs.writeFileSync(path.join(dir, f), r.t);
  }
  const src = fs.readFileSync(path.join(dir, 'mncad-stop.mjs'), 'utf8');
  ok(!/fin\.includes\(ws\(lam\)\)\s*\?\s*fin/.test(src), 'hák Stop už nebere přepis místo lam (díra kola 15)');
  ok(/mismatchReason/.test(src), 'hák Stop blokuje nesoulad i při ok kontrole');
  const { turnOf } = await import(pathToFileURL(path.join(dir, 'mncad-stop.mjs')).href);
  const MSG = 'PŘEDÁVACÍ ZPRÁVA MNCADu\nStav: HOTOVO\nJ L1 value=1 verified=1';
  const tr = (final) => {
    const f = path.join(dir, `t-${Math.random().toString(36).slice(2)}.jsonl`);
    const rows = [
      { type: 'user', message: { role: 'user', content: 'Vymodeluj desku.' } },
      { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tu1', name: 'Bash', input: {} }] } },
      { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: 'ok' }] }, toolUseResult: {} },
      { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: final }] } },
    ];
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    return f;
  };
  for (const lam of ['ok', '.', 'Stav: HOTOVO', 'HOTOVO', 'MNCAD']) {
    const t = turnOf({ transcript_path: tr(MSG), last_assistant_message: lam });
    ok(t.mismatch === true && t.answer !== MSG && t.answer.endsWith(lam), `lam „${lam}“ (podřetězec zprávy) = nesoulad, kontroluje se přepis i lam`);
  }
  for (const lam of [MSG, '', MSG + '\n']) {
    const t = turnOf({ transcript_path: tr(MSG), last_assistant_message: lam });
    ok(t.mismatch === undefined && t.answer.replace(/\s+$/, '') === MSG, `shoda / prázdný lam projde (${JSON.stringify(lam).slice(0, 20)})`);
  }

  await p.goto(BASE + '/cad', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: S + 'r24y16-cad.png' });
  ok(errs.length === 0, `žádné chyby stránky (${errs.join(' | ').slice(0, 200)})`);
  await b.close();
})().catch((e) => { console.log('FAIL: ' + e.stack); process.exitCode = 1; });
