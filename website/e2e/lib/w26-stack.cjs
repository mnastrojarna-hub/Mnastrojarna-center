// Vlna 26 (M26-01): místní „web“ pro e2e sdílení – jeden původ jako na hostingu, nic nejde ven:
//   přední server (E2E_FRONT, výchozí 3960): /cad/share/ → skutečné PHP úložiště, zbytek (i WebSocket HMR) → Next (E2E_NEXT)
//   živá relace: místní náhrada Supabase Realtime (fake-realtime.cjs, port 3961) – aplikace musí být sestavená / spuštěná s
//   NEXT_PUBLIC_CAD_LIVE_URL=http://127.0.0.1:3961 NEXT_PUBLIC_CAD_LIVE_KEY=e2e (viz npm skript / hlavička e2e)
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const rtLib = require('./fake-realtime.cjs');
const WEB = path.join(__dirname, '..', '..');

async function startStack({ next = process.env.E2E_NEXT || 'http://127.0.0.1:3962', front = Number(process.env.E2E_FRONT) || 3960, rtPort = 3961 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-w26-'));
  fs.mkdirSync(path.join(dir, 'www/cad/share'), { recursive: true });
  for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(WEB, 'public/cad/share', f), path.join(dir, 'www/cad/share', f));
  const phpPort = front + 5;
  const php = spawn('php', ['-S', `127.0.0.1:${phpPort}`, '-t', path.join(dir, 'www')], { stdio: 'ignore', env: { ...process.env, MN_SHARE_DATA: path.join(dir, 'store'), PHP_CLI_SERVER_WORKERS: '4' } });
  const rt = await rtLib.start(rtPort);
  const nx = new URL(next);
  const srv = http.createServer((q, r) => {
    const share = q.url.startsWith('/cad/share/');
    const to = share ? { host: '127.0.0.1', port: phpPort } : { host: nx.hostname, port: nx.port };
    const p = http.request({ ...to, method: q.method, path: q.url, headers: share ? q.headers : { ...q.headers, host: nx.host } }, (x) => {
      const h = { ...x.headers };
      if (h.location) h.location = h.location.replace(next, `http://127.0.0.1:${front}`);
      r.writeHead(x.statusCode, h);
      x.pipe(r);
    });
    p.on('error', () => (r.headersSent ? r.end() : (r.writeHead(502), r.end())));
    q.pipe(p);
  });
  srv.on('upgrade', (q, s, head) => {
    const c = net.connect(Number(nx.port), nx.hostname, () => {
      c.write(`${q.method} ${q.url} HTTP/1.1\r\n${Object.entries({ ...q.headers, host: nx.host }).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      if (head.length) c.write(head);
      s.pipe(c).pipe(s);
    });
    c.on('error', () => s.destroy());
    s.on('error', () => c.destroy());
  });
  await new Promise((r) => srv.listen(front, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${front}`;
  for (let i = 0; i < 100 && !(await fetch(`${BASE}/cad/share/?ping`).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100));
  return {
    BASE,
    dir,
    rt,
    /** prostředí pro CLI / MCP agenta */
    env: { ...process.env, NEXT_PUBLIC_CAD_LIVE_URL: rt.url, NEXT_PUBLIC_CAD_LIVE_KEY: 'e2e', MNCAD_ORIGIN: BASE, MNCAD_SHARE_STORE: `${BASE}/cad/share/`, MNCAD_REPORT_URL: 'http://127.0.0.1:9/' },
    /** nejnovější svazek CLI (node scripts/cad-cli-build.mjs) */
    cli: path.join(WEB, 'public/cad/cli', JSON.parse(fs.readFileSync(path.join(WEB, 'public/cad/cli/latest.json'), 'utf8')).version, 'mncad.mjs'),
    close() {
      php.kill();
      rt.close();
      srv.closeAllConnections?.();
      srv.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
module.exports = { startStack };
