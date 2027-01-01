// Místní napodobenina webu pro zkoušky sdílení: jedna adresa, za ní sestavená aplikace (E2E_NEXT) a skutečné úložiště odkazů
// (public/cad/share přes `php -S`) v dočasné složce. Na skutečný web se nic neposílá.
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const freePort = () => new Promise((done) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });

/** { base, root, off(ano), stop() } – off(true) = úložiště přestane odpovídat */
async function startWeb() {
  const next = new URL(process.env.E2E_NEXT || process.env.E2E_BASE || 'http://127.0.0.1:4084');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mn-uloziste-'));
  fs.mkdirSync(path.join(root, 'cad', 'share'), { recursive: true });
  for (const f of ['index.php', 'store.php']) fs.copyFileSync(path.join(__dirname, '..', '..', 'public', 'cad', 'share', f), path.join(root, 'cad', 'share', f));
  const phpPort = await freePort();
  const php = spawn(process.env.MN_SHARE_PHP || 'php', ['-S', `127.0.0.1:${phpPort}`, '-t', root], { env: { ...process.env, PHP_CLI_SERVER_WORKERS: '6', MN_SHARE_RATE: '5000' }, stdio: 'ignore' });
  let dead = false;
  const srv = http.createServer((req, res) => {
    const store = req.url.startsWith('/cad/share/');
    if (store && dead) return req.socket.destroy();
    const up = http.request({ host: '127.0.0.1', port: store ? phpPort : Number(next.port || 80), method: req.method, path: req.url, headers: req.headers }, (r) => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res); });
    up.on('error', () => { try { res.writeHead(502); res.end(); } catch { /* spojení už je zavřené */ } });
    req.pipe(up);
  });
  const port = await freePort();
  await new Promise((done) => srv.listen(port, '127.0.0.1', done));
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 60 && !(await fetch(`${base}/cad/share/?ping`).then((r) => r.ok, () => false)); i++) await new Promise((done) => setTimeout(done, 100));
  return { base, root, off: (v) => { dead = v; }, stop: () => { php.kill(); srv.closeAllConnections?.(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
module.exports = { startWeb };
