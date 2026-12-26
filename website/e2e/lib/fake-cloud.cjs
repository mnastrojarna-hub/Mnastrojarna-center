// Falešný server cloudové mezipaměti (vlna 26, C1) pro testy a e2e: stejné odpovědi a pravidla jako
// supabase-cad/migrations/20261226120000_cad_cloud_cache.sql, jen v paměti. Pravidla skutečné databáze a úložiště ověřuje
// supabase-cad/tests/cloud/test.mjs.
const http = require('http');
const { createHash, randomUUID } = require('crypto');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const FILE = 8388608;

async function fakeCloud(o = {}) {
  const st = { maxTotal: 500 * 1048576, maxSet: 40 * 1048576, savesPerDay: 100, monthDownload: 2 ** 31, reason: null, missing: false, delay: 0, ...o };
  const sets = new Map();
  const files = new Map(); // název → { set, size, held, data }
  const log = []; // každý požadavek: { method, path, bytes }
  const seen = []; // všechno, co server dostal (kontrola, že nic nejde přečíst)
  let saves = 0;
  let down = 0;
  const live = (s) => s && s.exp > Date.now();
  const sweep = () => { for (const [n, f] of files) if (!live(sets.get(f.set))) files.delete(n); for (const [id, s] of sets) if (!live(s)) sets.delete(id); };
  const held = () => [...files.values()].reduce((s, f) => s + f.held, 0);
  const no = (reason) => ({ ok: false, reason });
  const rpc = {
    cad_cloud_status: () => (st.reason ? no(st.reason) : { ok: true, reason: null }),
    cad_cloud_begin: (b) => {
      if (st.reason) return no(st.reason);
      if (b.p_sizes.some((n) => n > FILE) || b.p_sizes.reduce((s, n) => s + n, 0) > st.maxSet) return no('too-big');
      if (held() + b.p_sizes.length * FILE > st.maxTotal) return no('full');
      if (++saves > st.savesPerDay) return no('too-many');
      const id = randomUUID();
      sets.set(id, { exp: Date.now() + b.p_days * 864e5, days: b.p_days, read: b.p_read, del: b.p_delete, ready: false, until: 0 });
      const names = b.p_sizes.map((size) => { const n = `v1/${randomUUID().replace(/-/g, '')}.bin`; files.set(n, { set: id, size, held: FILE, data: null }); return n; });
      return { ok: true, id, names, expires_at: new Date(sets.get(id).exp).toISOString() };
    },
    cad_cloud_commit: (b) => {
      const s = sets.get(b.p_id);
      if (!live(s) || s.del !== sha(b.p_delete)) return no('not-found');
      const mine = [...files.values()].filter((f) => f.set === b.p_id);
      if (mine.some((f) => !f.data || f.data.length !== f.size)) { s.exp = 0; sweep(); return no('incomplete'); }
      for (const f of mine) f.held = f.size;
      s.ready = true;
      return { ok: true, expires_at: new Date(s.exp).toISOString() };
    },
    cad_cloud_open: (b) => {
      const s = sets.get(b.p_id);
      if (!live(s) || !s.ready || s.read !== sha(b.p_read)) return no('not-found');
      const mine = [...files].filter(([, f]) => f.set === b.p_id);
      down += mine.reduce((n, [, f]) => n + f.size, 0);
      if (down > st.monthDownload) return no('traffic');
      s.until = Date.now() + 6e5;
      return { ok: true, expires_at: new Date(s.exp).toISOString(), files: mine.map(([name, f]) => ({ name, size: f.size })) };
    },
    cad_cloud_delete: (b) => { const s = sets.get(b.p_id); if (s && s.del === sha(b.p_delete)) { s.exp = 0; sweep(); } return { ok: true }; },
  };
  const server = http.createServer((q, r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-upsert', 'access-control-allow-methods': '*' };
    if (q.method === 'OPTIONS') return r.writeHead(204, cors).end();
    const buf = [];
    q.on('data', (c) => buf.push(c));
    q.on('end', () => setTimeout(() => {
      const body = Buffer.concat(buf);
      log.push({ method: q.method, path: q.url, bytes: body.length });
      seen.push(Buffer.from(JSON.stringify(q.headers)), body);
      const end = (code, x) => { r.writeHead(code, { ...cors, 'content-type': Buffer.isBuffer(x) ? 'application/octet-stream' : 'application/json' }); r.end(Buffer.isBuffer(x) ? x : JSON.stringify(x)); };
      const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(q.url);
      if (fn) return st.missing || !rpc[fn[1]] ? end(404, { code: 'PGRST202' }) : end(200, rpc[fn[1]](JSON.parse(body.toString() || '{}')));
      const m = /^\/storage\/v1\/object\/(authenticated\/)?cad-cloud\/(.+)$/.exec(q.url);
      const f = m && files.get(m[2]);
      const s = f && sets.get(f.set);
      if (q.method === 'POST') { if (!live(s) || s.ready || f.data || body.length > FILE) return end(400, { error: 'denied' }); f.data = body; return end(200, {}); }
      if (q.method === 'GET') return m?.[1] && live(s) && s.ready && s.until > Date.now() ? end(200, f.data) : end(400, { error: 'not found' });
      return end(400, {});
    }, st.delay));
  });
  await new Promise((ok) => server.listen(st.port ?? 0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}`, st, sets, files, log, seen, sweep, stored: () => files.size, close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
module.exports = { fakeCloud };
