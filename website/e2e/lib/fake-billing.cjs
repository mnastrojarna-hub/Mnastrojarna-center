// Účty a licence (vlna 28) pro zkoušky: skutečná migrace v dočasné místní databázi PostgreSQL a malá brána, která se chová jako
// Supabase – účty s heslem, odkazy z e-mailu a volání funkcí databáze s rolí a uživatelem přihlášeného. Správa = `admin()` (jako CRM).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { randomUUID } = require('crypto');
const MIG = (n) => fs.readFileSync(path.resolve(__dirname, '../../../supabase-cad/migrations', n), 'utf8');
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
    create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz, pass text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;`);
  sql(MIG('20261205150000_cad_agent_reports.sql'));
  let adminKey = '';
  const migrate = () => { sql(MIG('20261228090000_cad_billing.sql')); adminKey = sql("select cad_billing_private.new_admin_key('CRM')"); };

  const access = new Map(); // přístupový klíč → id uživatele
  const refresh = new Map();
  const log = []; // { path, body } – co brána dostala
  /** down = server neodpovídá; confirm = nový účet musí nejdřív potvrdit e-mail */
  const st = { down: false, confirm: false };
  const login = (id, email) => { const [a, r] = [`a-${randomUUID()}`, `r-${randomUUID()}`]; access.set(a, id); refresh.set(r, id); return { access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer', user: { id, email } }; };
  const user = (where) => { const r = sql(`select json_build_object('id', id, 'email', email, 'ok', email_confirmed_at is not null, 'pass', pass) from auth.users where ${where}`); return r ? JSON.parse(r) : null; };
  const drop = (id, but) => { for (const m of [access, refresh]) for (const [k, v] of m) if (v === id && k !== but) m.delete(k); };
  const weak = (p) => String(p).length < 10;
  const auth = {
    signup: (b) => {
      if (user(`email = ${q(b.email)}`)) return [422, { error_code: 'user_already_exists' }];
      if (weak(b.password)) return [422, { error_code: 'weak_password' }];
      const id = randomUUID();
      sql(`insert into auth.users values (${q(id)}, ${q(b.email)}, ${st.confirm ? 'null' : 'now()'}, ${q(b.password)})`);
      return [200, st.confirm ? { id, email: b.email } : login(id, b.email)];
    },
    'token?grant_type=password': (b) => {
      const u = user(`email = ${q(b.email)}`);
      if (!u || u.pass !== b.password) return [400, { error_code: 'invalid_credentials' }];
      return u.ok ? [200, login(u.id, u.email)] : [400, { error_code: 'email_not_confirmed' }];
    },
    'token?grant_type=refresh_token': (b) => { const u = refresh.has(b.refresh_token) && user(`id = ${q(refresh.get(b.refresh_token))}`); refresh.delete(b.refresh_token); return u ? [200, login(u.id, u.email)] : [400, { error_code: 'refresh_token_not_found' }]; },
    recover: () => [200, {}],
    user: (b, t) => {
      const id = access.get(t);
      if (!id) return [403, { error_code: 'bad_jwt' }];
      if (weak(b.password)) return [422, { error_code: 'weak_password' }];
      if (user(`id = ${q(id)}`).pass === b.password) return [422, { error_code: 'same_password' }];
      sql(`update auth.users set pass = ${q(b.password)} where id = ${q(id)}`);
      return [200, { id }];
    },
    'logout?scope=local': (_, t) => { access.delete(t); return [204, null]; },
    'logout?scope=others': (_, t) => { drop(access.get(t), t); return [204, null]; },
    'logout?scope=global': (_, t) => { drop(access.get(t)); return [204, null]; },
  };
  /** část adresy za # z odkazu v e-mailu; type = signup | recovery */
  const mailLink = (email, type) => {
    if (type === 'signup') sql(`update auth.users set email_confirmed_at = now() where email = ${q(email)}`);
    return `#access_token=${login(user(`email = ${q(email)}`).id, email).access_token}&expires_in=3600&token_type=bearer&type=${type}`;
  };
  const HTTP = { 42501: 403, 23505: 409, 53400: 503 };
  const call = (fn, args, bearer, headers = {}) => {
    const uid = access.get(bearer);
    if (bearer.startsWith('a-') && !uid) return [401, { code: 'PGRST301', message: 'JWT expired' }];
    const kind = sql(`select t.typname from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype where n.nspname = 'public' and p.proname = ${q(fn)}`);
    if (!kind) return [404, { code: 'PGRST202' }];
    const ex = `public.${fn}(${Object.entries(args).map(([k, v]) => `"${k.replace(/[^a-z_]/g, '')}" => ${q(v)}`).join(', ')})`;
    const r = psql(`begin; set local request.jwt.claim.sub = ${q(uid ?? '')}; set local request.headers = ${q(headers)}; set local role ${uid ? 'authenticated' : 'anon'}; select ${kind === 'void' ? ex : `to_json(${ex})`}; commit;`);
    if (r.status === 0) return kind === 'void' ? [204, null] : [200, r.stdout.trim()];
    const m = /ERROR:\s+(\w{5}): (.*)/.exec(r.stderr) ?? [0, 'XX000', r.stderr];
    return [HTTP[m[1]] ?? (m[1].startsWith('XX') ? 500 : 400), { code: m[1], message: m[2], details: null, hint: null }];
  };
  const server = http.createServer((rq, rs) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, PUT, OPTIONS' };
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
        const a = rq.url.startsWith('/auth/v1/') && auth[rq.url.slice(9).replace(/[?&]redirect_to=[^&]*/, '')];
        const f = /^\/rest\/v1\/rpc\/(\w+)$/.exec(rq.url);
        out = a ? a(b, bearer) : f ? call(f[1], b, bearer, rq.headers) : [404, {}];
      } catch (e) { out = [500, { message: String(e) }]; }
      rs.writeHead(out[0], { ...cors, 'content-type': 'application/json' });
      rs.end(out[1] === null ? undefined : typeof out[1] === 'string' ? out[1] : JSON.stringify(out[1]));
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  /** zásah správy stejnou cestou jako CRM */
  const admin = (fn, args = {}) => {
    const [status, out] = call(`cad_billing_admin_${fn}`, args, '', { 'x-mncad-admin-key': adminKey, 'x-mncad-admin-who': 'spravce@example.test' });
    if (status >= 300) throw new Error(`${fn}: ${JSON.stringify(out)}`);
    return out === null || out === '' ? null : JSON.parse(out);
  };
  return {
    url: `http://127.0.0.1:${server.address().port}`, sql, migrate, log, st, admin, mailLink, adminKey: () => adminKey,
    /** všechny přístupové klíče propadnou (hodina uběhla) */ expire: () => access.clear(),
    calls: (fn) => log.filter((x) => x.path.endsWith(`/${fn}`)),
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
module.exports = { fakeBilling };
