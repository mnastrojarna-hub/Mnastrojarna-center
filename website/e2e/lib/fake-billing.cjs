// Tarify (vlna 28) pro zkoušky: skutečná migrace v dočasné místní databázi PostgreSQL a malá brána, která se chová jako
// Supabase – přihlášení kódem (kód je vždy KOD) a volání funkcí databáze s rolí a uživatelem přihlášeného.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { randomUUID } = require('crypto');
const MIG = path.resolve(__dirname, '../../../supabase-cad/migrations/20261228090000_cad_billing.sql');
const KOD = '482915';
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`);

async function fakeBilling() {
  const root = '/usr/lib/postgresql';
  const ver = fs.existsSync(root) ? fs.readdirSync(root).sort((a, b) => b - a)[0] : null;
  if (!ver) throw new Error('chybí PostgreSQL (/usr/lib/postgresql) – zkouška tarifů potřebuje databázi');
  const bin = `${root}/${ver}/bin`;
  const dir = fs.mkdtempSync('/var/tmp/mncad-tarify-');
  const su = process.getuid() === 0; // server PostgreSQL odmítá běžet pod rootem
  if (su) spawnSync('chown', ['postgres', dir]);
  const sh = (cmd, args, input) => spawnSync(su ? 'runuser' : cmd, su ? ['-u', 'postgres', '--', cmd, ...args] : args, { input, encoding: 'utf8', cwd: '/' });
  const must = (r, co) => { if (r.status !== 0) throw new Error(`${co}: ${r.stderr || r.stdout || r.error}`); return r.stdout; };
  const stop = () => { sh(`${bin}/pg_ctl`, ['-D', `${dir}/d`, '-m', 'immediate', 'stop']); fs.rmSync(dir, { recursive: true, force: true }); };
  const psql = (text) => sh(`${bin}/psql`, ['-h', dir, '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'], text);
  const sql = (text) => must(psql(text), 'SQL').trim();
  must(sh(`${bin}/initdb`, ['-D', `${dir}/d`, '-A', 'trust', '--locale=C.UTF-8', '-E', 'UTF8', '-U', 'postgres']), 'initdb');
  must(sh(`${bin}/pg_ctl`, ['-D', `${dir}/d`, '-o', `-k ${dir} -c listen_addresses='' -c fsync=off`, '-l', `${dir}/log`, '-w', 'start']), 'pg_ctl');
  process.on('exit', stop);
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1));
  sql(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;`);
  const migrate = () => sql(fs.readFileSync(MIG, 'utf8'));

  const access = new Map(); // přístupový klíč → id uživatele
  const refresh = new Map();
  const log = []; // { path, body } – co brána dostala
  const st = { down: false };
  const login = (id, email) => { const [a, r] = [`a-${randomUUID()}`, `r-${randomUUID()}`]; access.set(a, id); refresh.set(r, { id, email }); return { access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer', user: { id, email } }; };
  const auth = {
    otp: (b) => [/@example\.test$/.test(b.email) ? 200 : 400, {}],
    verify: (b) => {
      if (b.token !== KOD) return [403, { error_code: 'otp_expired' }];
      const id = sql(`insert into auth.users values (${q(randomUUID())}, ${q(b.email)}, now()) on conflict (email) do update set email_confirmed_at = now() returning id`);
      return [200, login(id, b.email)];
    },
    'token?grant_type=refresh_token': (b) => { const u = refresh.get(b.refresh_token); refresh.delete(b.refresh_token); return u ? [200, login(u.id, u.email)] : [400, { error_code: 'refresh_token_not_found' }]; },
    'logout?scope=local': (_, t) => { access.delete(t); return [204, null]; },
  };
  const HTTP = { 42501: 403, 23505: 409, 53400: 503 };
  const call = (fn, args, bearer) => {
    const uid = access.get(bearer);
    if (bearer.startsWith('a-') && !uid) return [401, { code: 'PGRST301', message: 'JWT expired' }];
    const kind = sql(`select t.typname from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype where n.nspname = 'public' and p.proname = ${q(fn)}`);
    if (!kind) return [404, { code: 'PGRST202' }];
    const ex = `public.${fn}(${Object.entries(args).map(([k, v]) => `"${k.replace(/[^a-z_]/g, '')}" => ${q(v)}`).join(', ')})`;
    const r = psql(`begin; set local request.jwt.claim.sub = ${q(uid ?? '')}; set local role ${uid ? 'authenticated' : 'anon'}; select ${kind === 'void' ? ex : `to_json(${ex})`}; commit;`);
    if (r.status === 0) return kind === 'void' ? [204, null] : [200, r.stdout.trim()];
    const m = /ERROR:\s+(\w{5}): (.*)/.exec(r.stderr) ?? [0, 'XX000', r.stderr];
    return [HTTP[m[1]] ?? (m[1].startsWith('XX') ? 500 : 400), { code: m[1], message: m[2], details: null, hint: null }];
  };
  const server = http.createServer((rq, rs) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (rq.method === 'OPTIONS') return rs.writeHead(204, cors).end();
    if (st.down) return rq.socket.destroy();
    let body = '';
    rq.on('data', (c) => (body += c));
    rq.on('end', () => {
      let out;
      try {
        const b = JSON.parse(body || '{}');
        log.push({ path: rq.url, body });
        const bearer = String(rq.headers.authorization ?? '').replace(/^Bearer /, '');
        const a = rq.url.startsWith('/auth/v1/') && auth[rq.url.slice(9)];
        const f = /^\/rest\/v1\/rpc\/(\w+)$/.exec(rq.url);
        out = a ? a(b, bearer) : f ? call(f[1], b, bearer) : [404, {}];
      } catch (e) { out = [500, { message: String(e) }]; }
      rs.writeHead(out[0], { ...cors, 'content-type': 'application/json' });
      rs.end(out[1] === null ? undefined : typeof out[1] === 'string' ? out[1] : JSON.stringify(out[1]));
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${server.address().port}`, KOD, sql, migrate, log, st,
    /** všechny přístupové klíče propadnou (hodina uběhla) */ expire: () => access.clear(),
    calls: (fn) => log.filter((x) => x.path.endsWith(`/${fn}`)),
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
module.exports = { fakeBilling };
