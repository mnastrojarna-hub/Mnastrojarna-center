/**
 * Kontrola úplnosti hlášení (HL28-05): umělá chyba na každém druhu místa příkazové řádky musí dorazit do zkušebního příjmu.
 * Kolik druhů se vyvolá, tolik jich musí přijít; při výpadku příjmu se nesmí ztratit žádný. Bez prohlížeče, jen místní port.
 * Stránku a její vlákna zkouší cad-w28-hlidac, server cad/w28hlaseni/server-php.test.ts, tichá místa quiet-places.test.ts.
 */
const fs = require('fs'), path = require('path'), http = require('http'), { spawn } = require('child_process');
const K = require('./lib/klik.cjs');
const { S, ok } = K.suite('cad-w28-uplnost', process.argv[2]);
const CLI = path.resolve(__dirname, '../public/cad/cli');
const entry = path.join(CLI, JSON.parse(fs.readFileSync(path.join(CLI, 'latest.json'), 'utf8')).version, 'mncad.mjs');
const box = 'kvádr 40 30 10\n';
/** druh místa, skript, proměnné, přepínače, očekávaný kód hlášení */
const CASES = [
  ['neznámý příkaz', 'kvádr 40 30 10\nblafni 5\n', {}, [], /./],
  ['chyba geometrie', box + 'zaoblení R500 všechny hrany\n', {}, [], /./],
  ['přísný běh STOP', box + 'blafni 5\n', {}, ['--strict'], /stop|parse|syntax|unknown/],
  ['chybějící soubor', 'otevřít "neni.step"\n', {}, [], /missing/],
  ['výjimka ve vlákně výpočtu', box, { MNCAD_TEST_FAULT: 'throw' }, [], /crash/],
  ['konec procesu výpočtu', box, { MNCAD_TEST_FAULT: 'exit' }, [], /crash|exit/],
  ['pád jádra', box, { MNCAD_TEST_FAULT: 'fatal' }, [], /crash|fatal|kernel/],
  ['časový limit', box, { MNCAD_TEST_FAULT: 'busy:60000' }, ['--timeout', '6'], /timeout/],
  ['nedostatek paměti', box, { MNCAD_TEST_FAULT: 'grow:900' }, ['--max-mem', '600'], /mem/],
];

(async () => {
  const got = new Map();
  let up = true, now = '';
  const srv = http.createServer(async (q, s) => {
    let b = '';
    for await (const c of q) b += c;
    if (!up) return q.socket.destroy();
    const j = JSON.parse(b);
    got.set(j.p_request_id, { who: now, code: j.p_report.code || '', r: j.p_report });
    s.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: j.p_request_id }));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const home = path.join(S, 'domov'); // vlastní domovská složka: trvalá schránka zakázek tohoto počítače se zkoušky netýká
  fs.mkdirSync(home, { recursive: true });
  const run = (args, env, cwd, input) => new Promise((done) => {
    const k = spawn(process.execPath, [entry, ...args], { cwd, env: { ...process.env, HOME: home, USERPROFILE: home, XDG_STATE_HOME: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home, MNCAD_REPORT: '1', MNCAD_REPORT_URL: url, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    let o = '';
    k.stdout.on('data', (d) => (o += d));
    k.stderr.on('data', (d) => (o += d));
    k.on('close', (code) => done({ code, o }));
    k.stdin.end(input || '');
  });
  for (const [i, [name, script, env, args, want]] of CASES.entries()) {
    const dir = path.join(S, `p${i}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 's.txt'), script);
    now = name;
    up = i % 2 === 0; // každý druhý případ má při běhu výpadek příjmu a musí dorazit potom
    const r = await run(['run', 's.txt', '--out', 'out', ...args], env, dir);
    if (!up) {
      up = true;
      await run(['report', '--flush', '--out', 'out'], {}, dir);
    }
    const mine = [...got.values()].filter((x) => x.who === name).map((x) => x.code);
    ok(mine.some((c) => want.test(c)), `${name}${i % 2 ? ' (výpadek, potom dodatečně)' : ''}: dorazilo [${mine.join(', ')}] (kód běhu ${r.code})${mine.length ? '' : ' ' + r.o.slice(-400)}`);
  }
  ok(new Set([...got.values()].map((x) => x.who)).size === CASES.length, `vyvoláno ${CASES.length} druhů chyb, dorazilo ${new Set([...got.values()].map((x) => x.who)).size}`);
  // čistý běh nic nehlásí
  now = 'čistý běh';
  const dir = path.join(S, 'cisty');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 's.txt'), box);
  await run(['run', 's.txt', '--out', 'out'], {}, dir);
  const extra = [...got.values()].filter((x) => x.who === now).map((x) => `${x.code}: ${x.r.actual.slice(0, 160)}`);
  ok(!extra.length, `běh bez chyby nic nehlásí ${extra.join(' | ')}`);
  srv.close();
})();
