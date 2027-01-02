// Vlna 28 (AG28-06): dlouhá úloha přes skutečné MCP (stdio) i CLI. Nástroj odpoví včas číslem a průběhem, výsledek se dočte
// dalším voláním, a to i po zabití výpočtu (kill -9) a po zabití serveru MCP. Dokud není hotovo, odpověď to výslovně říká.
// Každá operace modelu je prodloužená (MCAD_TEST_FAULT=busy), takže úloha trvá déle než limit nástroje. Bez prohlížeče.
// Spuštění: MCAD_CLI=<…/mcad.mjs> scripts/zkouska.sh node e2e/cad-w28-uloha.e2e.cjs [složka]
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CLI = process.env.MCAD_CLI || (() => {
  const root = path.join(__dirname, '../public/cad/cli');
  const v = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'mcad.mjs'))).sort((a, b) => fs.statSync(path.join(root, b)).mtimeMs - fs.statSync(path.join(root, a)).mtimeMs)[0];
  return path.join(root, v, 'mcad.mjs');
})();
const S = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'mcad-uloha-'));
const env = { ...process.env, MCAD_REPORT_URL: 'http://127.0.0.1:9/', MNCAD_REPORT_URL: 'http://127.0.0.1:9/', MCAD_LANG: 'cs' };
const SLOW = { ...env, MCAD_TEST_FAULT: 'busy:2500' };
let fails = 0;
const ok = (c, m, d) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${c || d === undefined ? '' : `\n     ${String(d).slice(0, 1500)}`}`); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = (n) => { const d = path.join(S, n); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); return d; };
const cli = (cwd, args, e = env) => { const t = Date.now(); const r = spawnSync(process.execPath, [CLI, ...args], { cwd, env: e, encoding: 'utf8', maxBuffer: 64e6 }); return { code: r.status, out: r.stdout, err: r.stderr, ms: Date.now() - t }; };
const state = (cwd, id) => JSON.parse(fs.readFileSync(path.join(cwd, 'mcad-out/.ulohy', id, 'stav.json'), 'utf8'));
const PART = 'nový díl Deska zkušební\nmateriál C45\nkvádr 100 60 12\ndíra 9 skrz v 12 12\ndíra 9 skrz v 88 12\ndíra 9 skrz v 12 48\ndíra 9 skrz v 88 48\ndíra 20 skrz v 50 30';
const BRIEF = 'deska 100 x 60 x 12 z C45, 4 díry Ø9 v rozích 12 mm od krajů';

/** klient MCP s vlastním limitem na odpověď nástroje */
function mcp(cwd, args = [], e = env) {
  const p = spawn(process.execPath, [CLI, 'mcp', ...args], { cwd, env: e, stdio: ['pipe', 'pipe', 'ignore'] });
  const wait = new Map();
  let buf = '';
  let n = 0;
  p.stdout.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { const m = JSON.parse(buf.slice(0, i)); wait.get(m.id)?.(m.result ?? m.error); wait.delete(m.id); }
  });
  const rpc = (method, params) => new Promise((res) => { wait.set(++n, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  return { p, rpc, init: () => rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'zkouska', version: '1' } }), call: async (name, a) => { const t = Date.now(); const r = await rpc('tools/call', { name, arguments: a }); return { ...r, text: r.content?.[0]?.text ?? '', s: r.structuredContent ?? {}, ms: Date.now() - t }; } };
}
/** co z balíku nesmí záviset na výpadku (bez čísla zakázky a otisků souborů s časem) */
const essence = (d) => {
  const b = JSON.parse(fs.readFileSync(path.join(d, 'balik.json'), 'utf8'));
  const cut = (s) => s.replace(/Z\d{8}-[0-9a-f]+/g, 'Z');
  return JSON.stringify({ status: b.status, files: b.files.map((f) => f.name).sort(), repairs: b.repairs, open: b.open, assumed: b.assumed, message: cut(b.message) });
};
const mustSayRunning = (r, what) => ok(r.s.status === 'running' && r.s.finished === false && /NENÍ HOTOVO/.test(r.text) && !/HOTOVO\n|Soubory:/.test(r.text) && /^U-/.test(r.s.task?.id ?? ''), `${what}: číslo úlohy, průběh a výslovně není hotovo`, r.text);

(async () => {
  // vzor bez výpadku
  const ref = dir('vzor');
  fs.writeFileSync(path.join(ref, 'dil.txt'), PART);
  const r1 = cli(ref, ['balik', '--script', 'dil.txt', '--json']);
  const j1 = JSON.parse(r1.out);
  ok([0, 2].includes(r1.code) && j1.files.length === 4, `úloha bez výpadku: kód ${r1.code}, 4 soubory`, r1.out + r1.err);
  const want = essence(j1.dir);

  // ── MCP: úloha delší než limit nástroje ──
  let d = dir('mcp');
  let c = mcp(d, ['--wait', '4'], SLOW);
  await c.init();
  let r = await c.call('export_manufacturing_package', { script: PART });
  ok(r.ms < 6500, `MCP odpověděl za ${r.ms} ms (limit 4 s)`);
  mustSayRunning(r, 'MCP první odpověď');
  const id = r.s.task?.id;
  const again = await c.call('export_manufacturing_package', { script: PART });
  ok(again.s.task?.id === id, 'stejné volání znovu se připojí k běžící úloze, nepočítá se dvakrát', again.text);
  const st = await c.call('stav', { wait: 1 });
  mustSayRunning(st, 'nástroj stav bez čísla');
  // výpadek výpočtu i serveru
  const point = () => { const p = state(d, id).dir; return !!p && fs.existsSync(path.join(p, '.mcad-pokracovani.json')); };
  for (let i = 0; i < 400 && !point(); i++) await sleep(200); // uprostřed stavby modelu
  const s1 = state(d, id);
  if (!(s1.pid > 0)) throw new Error('výpočet neběží'); // kill(0) by zabil i zkoušku
  process.kill(s1.pid, 'SIGKILL');
  c.p.kill('SIGKILL');
  await sleep(500);
  c = mcp(d, ['--wait', '4'], SLOW);
  await c.init();
  let calls = 0;
  let after = null;
  do {
    r = await c.call('stav', { task: id });
    after ??= r;
    if (r.s.status === 'running') mustSayRunning(r, `po výpadku, volání ${++calls}`);
    if (r.ms > 6500) ok(false, `stav odpověděl až za ${r.ms} ms`);
  } while (r.s.status === 'running' && calls < 60);
  ok(['done', 'needs_confirmation'].includes(r.s.status) && r.s.files.length === 4 && r.s.files.every((f) => fs.statSync(f.path).size === f.bytes), `MCP: úloha dokončena přes ${calls + 1} volání po zabití výpočtu i serveru (${r.s.task?.elapsed_s} s, pokusů ${r.s.task?.attempts})`, r.text);
  ok(state(d, id).reached % 100000 > 1, `druhý pokus navázal uvnitř stavby modelu od řádku ${state(d, id).reached % 100000}`);
  ok(r.s.task?.attempts === 2, 'proběhly právě dva pokusy');
  ok(essence(r.s.dir) === want, 'výsledek po výpadku je stejný jako bez výpadku', essence(r.s.dir) + '\n' + want);
  const log = fs.readFileSync(path.join(d, 'mcad-out/.ulohy', id, 'beh.log'), 'utf8');
  ok(/run\.killed/.test(log), 'zabitý výpočet je nahlášený (run.killed)');
  ok(fs.readdirSync(path.join(d, 'mcad-out')).filter((x) => !x.startsWith('.') && fs.statSync(path.join(d, 'mcad-out', x)).isDirectory()).length === 1, 'vznikl jeden balík, ne dva');
  // hotový balík je zakázkou serveru
  // prodloužený běh delší než limit vrátí číslo B-1 (ZV28-04); výsledek dodá stav
  const whole = async (x) => { for (let i = 0; i < 30 && /^B-/.test(x.s.task?.id ?? ''); i++) x = await c.call('stav', { task: x.s.task.id }); return x; };
  const j = await whole(await c.call('run', { script: 'stav' }));
  ok(/job=Z\d+/.test(j.text) && !j.isError, 'po dokončení pracuje nástroj run s hotovým balíkem', j.text);
  ok((await whole(await c.call('stav', {}))).s.status !== 'running', 'bez běžící úlohy vrací stav zakázku');
  ok((await c.call('stav', { task: '../../x' })).isError === true, 'neplatné číslo úlohy odmítne');
  // zakázku, na které úloha pracuje, nikdo souběžně nemění
  const rep = await c.call('repair_drawing', {});
  mustSayRunning(rep, 'oprava výkresu nad zakázkou');
  const no = await c.call('run', { script: 'stav' });
  ok(no.isError === true && no.text.includes(rep.s.task.id), 'run během úlohy odmítne a řekne její číslo', no.text);
  const stop = await c.call('stav', { task: rep.s.task.id, stop: true });
  ok(stop.s.status === 'cancelled' && stop.isError === true && !/HOTOVO\n/.test(stop.text), 'zrušená úloha nic hotového netvrdí', stop.text);
  ok(!(await whole(await c.call('run', { script: 'stav' }))).isError, 'po zrušení jde zakázka dál');
  c.p.stdin.end();

  // ── CLI: hostitel příkaz ukončí, úloha doběhne ──
  d = dir('cli');
  fs.writeFileSync(path.join(d, 'dil.txt'), PART);
  const p = spawn(process.execPath, [CLI, 'balik', '--script', 'dil.txt'], { cwd: d, env: SLOW });
  let err = '';
  p.stderr.on('data', (x) => (err += x));
  await sleep(8000);
  const cid = /U-[0-9a-z-]+/i.exec(err)?.[0];
  ok(!!cid && /NENÍ HOTOVO/.test(err), 'CLI vypíše číslo úlohy dřív, než ho limit hostitele ukončí', err);
  p.kill('SIGTERM');
  await sleep(300);
  let q = cli(d, ['stav', cid, '--wait', '2', '--json'], SLOW);
  ok(q.code === 7 && JSON.parse(q.out).status === 'running' && q.ms < 4500, `mcad stav --wait 2: kód 7 za ${q.ms} ms`, q.out + q.err);
  // výpadek uprostřed výkresu
  while (state(d, cid).status === 'running' && state(d, cid).steps < 3) await sleep(100);
  const s2 = state(d, cid);
  ok(s2.status === 'running', `zabití po ${s2.steps} krocích`);
  if (s2.status === 'running' && s2.pid > 0) process.kill(s2.pid, 'SIGKILL');
  q = cli(d, ['stav'], SLOW);
  ok([0, 2].includes(q.code) && /Soubory:/.test(q.out), `mcad stav po výpadku dočká výsledku (kód ${q.code})`, q.out + q.err);
  const pack = JSON.parse(cli(d, ['stav', cid, '--json']).out);
  ok(essence(pack.dir) === want, 'CLI: výsledek po výpadku je stejný jako bez výpadku', essence(pack.dir) + '\n' + want);

  // úloha, kterou někdo pořád ukončuje, neskončí jako hotová
  d = dir('dokola');
  q = cli(d, ['balik', BRIEF, '--wait', '1', '--json'], { ...env, MCAD_TEST_FAULT: 'busy:60000' });
  const kid = JSON.parse(q.out).task.id;
  for (let i = 0; i < 40 && state(d, kid).status === 'running'; i++) {
    const s = state(d, kid);
    if (s.pid > 0) { try { process.kill(s.pid, 'SIGKILL'); } catch { /* skončil */ } }
    cli(d, ['stav', kid, '--wait', '2'], { ...env, MCAD_TEST_FAULT: 'busy:60000' });
  }
  q = cli(d, ['stav', kid, '--json']);
  ok(q.code === 1 && JSON.parse(q.out).status === 'failed', 'úloha bez postupu skončí jako nedokončená', q.out + q.err);

  if (!process.argv[2]) fs.rmSync(S, { recursive: true, force: true });
  console.log(fails ? `FAIL ${fails}` : 'VŠE OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + ((e && e.stack) || e)); process.exit(1); });
