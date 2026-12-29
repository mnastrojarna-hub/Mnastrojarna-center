// Zkouška cloudové mezipaměti proti skutečnému Storage API a PostgREST (stack.sh up). Data jsou náhodné bajty.
//   node supabase-cad/tests/cloud/test.mjs
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const BASE = `http://127.0.0.1:${process.env.CLOUD_PORT ?? 8700}`;
const stack = fileURLToPath(new URL("./stack.sh", import.meta.url));
const sql = (q) => execFileSync(stack, ["psql", "-At", "-c", q], { encoding: "utf8" }).trim();
const disk = () => Number(execFileSync(stack, ["files"], { encoding: "utf8" }));
const sha = (t) => createHash("sha256").update(t).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => (console.log(`${c ? "ok" : "FAIL"}: ${m}`), c || bad++);
const key = { apikey: "sb_publishable_test", authorization: "Bearer sb_publishable_test" };
const rpc = async (fn, body, ip = "192.0.2.1") => {
  const r = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...key, "content-type": "application/json", "x-test-ip": ip }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const put = (name, data, extra = {}, method = "POST") => fetch(`${BASE}/storage/v1/object/cad-cloud/${name}`, { method, headers: { ...key, "content-type": "application/octet-stream", ...extra }, body: data });
const get = (name, kind = "authenticated/") => fetch(`${BASE}/storage/v1/object/${kind}cad-cloud/${name}`, { headers: key });
const del = (name) => fetch(`${BASE}/storage/v1/object/cad-cloud/${name}`, { method: "DELETE", headers: key });
const list = async (prefix = "v1") => {
  const r = await fetch(`${BASE}/storage/v1/object/list/cad-cloud`, { method: "POST", headers: { ...key, "content-type": "application/json" }, body: JSON.stringify({ prefix, limit: 100 }) });
  const j = await r.json();
  return Array.isArray(j) ? j.length : 0;
};
const until = async (f, ms = 30000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(300)) if (await f()) return true;
  return false;
};
async function save(sizes, o = {}) {
  const read = randomBytes(24).toString("hex"), dele = randomBytes(24).toString("hex");
  const b = await rpc("cad_cloud_begin", { p_sizes: sizes, p_days: o.days ?? 10, p_read: sha(read), p_delete: sha(dele) }, o.ip);
  if (!b.ok) return { b };
  const data = sizes.map((n) => randomBytes(n));
  const st = [];
  for (const [i, d] of data.entries()) st.push((await put(b.names[i], d)).status);
  return { b, read, dele, data, st, c: o.commit === false ? null : await rpc("cad_cloud_commit", { p_id: b.id, p_delete: dele }) };
}
sql("delete from cad_cloud_private.usage; update cad_cloud_private.settings set enabled=true, max_total_bytes=524288000, saves_per_client=20, max_month_download=2147483648");

// uložení a otevření
const a = await save([300000, 1200]);
ok(a.b.ok && a.st.every((s) => s === 200) && a.c.ok, `uložení dvou souborů (${a.st}) a potvrzení`);
ok(Math.abs(Date.parse(a.b.expires_at) - Date.now() - 10 * 864e5) < 60000, "platnost 10 dní");
ok((await get(a.b.names[0])).status >= 400, "bez otevření čtecím tokenem soubor nejde stáhnout");
ok((await rpc("cad_cloud_open", { p_id: a.b.id, p_read: "x".repeat(40) })).reason === "not-found", "špatný čtecí token = neexistuje");
ok((await rpc("cad_cloud_open", { p_id: a.b.id, p_read: a.dele })).reason === "not-found", "mazací token číst nesmí");
const o = await rpc("cad_cloud_open", { p_id: a.b.id, p_read: a.read });
ok(o.ok && o.files.length === 2 && o.files[0].name === a.b.names[0], "otevření vrátí soubory v pořadí");
const d0 = Buffer.from(await (await get(o.files[0].name)).arrayBuffer());
ok(d0.equals(a.data[0]), "stažená data jsou stejná");
ok((await get(o.files[0].name, "public/")).status >= 400, "veřejná adresa souboru neexistuje");

// cizí přístup
ok((await list()) === 0 && (await list("")) === 0, "seznam nejde vypsat ani v době, kdy je sada otevřená");
ok((await put(a.b.names[0], randomBytes(300000))).status >= 400, "uložený soubor nejde nahrát znovu");
ok((await put(a.b.names[0], randomBytes(300000), { "x-upsert": "true" })).status >= 400 && (await put(a.b.names[0], randomBytes(10), {}, "PUT")).status >= 400, "ani přepsat");
ok((await put(`v1/${"a".repeat(32)}.bin`, randomBytes(10))).status >= 400, "bez vyhrazení nejde nahrát nic");
await del(a.b.names[0]);
ok(Buffer.from(await (await get(a.b.names[0])).arrayBuffer()).equals(a.data[0]), "cizí soubor nejde smazat přes úložiště");
await rpc("cad_cloud_delete", { p_id: a.b.id, p_delete: a.read });
ok((await rpc("cad_cloud_open", { p_id: a.b.id, p_read: a.read })).ok, "ani s čtecím tokenem (příjemce odkazu nemaže)");
for (const t of ["sets", "files", "settings", "usage"]) {
  const r = await fetch(`${BASE}/rest/v1/${t}?select=*`, { headers: { ...key, "accept-profile": "cad_cloud_private" } });
  if (r.status < 400) ok(false, `tabulka ${t} je čitelná`);
}
ok(sql("set role anon; select count(*) from storage.objects") === "0", "role anon v databázi nevidí žádný objekt");
let denied = 0;
for (const q of ["select * from cad_cloud_private.sets", "select cad_cloud_private.sweep()", "select cad_cloud_private.held()", "update cad_cloud_private.settings set enabled = false"])
  try { sql(`set role anon; ${q}`); } catch { denied++; }
ok(denied === 4, "role anon nemá tabulky ani vnitřní funkce");

// mazání: soubor musí zmizet z disku úložiště, ne jen řádek
const before = disk();
await rpc("cad_cloud_delete", { p_id: a.b.id, p_delete: a.dele });
ok((await rpc("cad_cloud_open", { p_id: a.b.id, p_read: a.read })).reason === "not-found", "po Smazat hned už data nejdou otevřít");
ok((await get(a.b.names[0])).status >= 400, "a soubor hned nejde stáhnout");
ok(await until(() => disk() === before - 2), `soubory zmizely z disku úložiště (${before} → ${disk()})`);
sql("select cad_cloud_private.sweep()");
ok(sql("select count(*) from cad_cloud_private.sets") === "0" && sql("select cad_cloud_private.held()") === "0", "záznam zmizel až po souborech, místo je volné");

// vypršení: úklid spouští pg_cron sám
const e = await save([50000]);
await rpc("cad_cloud_open", { p_id: e.b.id, p_read: e.read });
sql(`update cad_cloud_private.sets set expires_at = now() where id = '${e.b.id}'`);
ok((await rpc("cad_cloud_open", { p_id: e.b.id, p_read: e.read })).reason === "not-found" && (await get(e.b.names[0])).status >= 400, "vypršelá sada nejde otevřít ani stáhnout");
sql("select cron.alter_job(jobid, schedule := '5 seconds') from cron.job where jobname = 'cad-cloud-sweep'");
ok(await until(() => disk() === 0 && sql("select count(*) from cad_cloud_private.sets") === "0", 60000), "naplánovaný úklid sám smazal soubor i záznam");
sql("select cron.alter_job(jobid, schedule := '*/10 * * * *') from cron.job where jobname = 'cad-cloud-sweep'");

// nedokončené a nepravdivé nahrávání
const h = await save([5000], { commit: false });
sql(`update cad_cloud_private.sets set created_at = now() - interval '2 hours' where id = '${h.b.id}'`);
ok((await put(h.b.names[0], randomBytes(10))).status >= 400, "po hodině už do vyhrazeného místa nahrát nejde");
sql("select cad_cloud_private.sweep()");
ok(await until(() => disk() === 0), "nedokončené nahrávání se uklidí");
sql("select cad_cloud_private.sweep()");
const L = randomBytes(24).toString("hex"), lb = await rpc("cad_cloud_begin", { p_sizes: [100], p_days: 1, p_read: sha("r" + L), p_delete: sha(L) });
await put(lb.names[0], randomBytes(900000));
ok(Number(sql("select cad_cloud_private.held()")) >= 8388608, "do potvrzení se počítá nejvyšší velikost souboru");
ok((await rpc("cad_cloud_commit", { p_id: lb.id, p_delete: L })).reason === "incomplete", "jiná velikost, než byla ohlášená, se nepotvrdí");
ok(await until(() => disk() === 0), "a smaže se");
sql("select cad_cloud_private.sweep()");
ok((await put((await rpc("cad_cloud_begin", { p_sizes: [100], p_days: 1, p_read: sha("q" + L), p_delete: sha(L) })).names[0], randomBytes(9 * 1048576))).status >= 400, "soubor nad 8 MB úložiště odmítne");

// stropy
ok((await save([9 * 1048576])).b.reason === "too-big" && (await save(Array(6).fill(8000000))).b.reason === "too-big", "soubor nad 8 MB a sestava nad 40 MB: too-big");
sql("update cad_cloud_private.settings set max_total_bytes = 30000000");
const many = await Promise.all(Array.from({ length: 8 }, () => rpc("cad_cloud_begin", { p_sizes: [1000], p_days: 1, p_read: sha(randomBytes(9)), p_delete: sha(randomBytes(9)) }, "192.0.2.7")));
ok(many.filter((x) => x.ok).length === 2 && many.filter((x) => x.reason === "full").length === 6, "celkový strop drží i při osmi požadavcích najednou");
sql("update cad_cloud_private.settings set max_total_bytes = 524288000, saves_per_client = 3");
const seq = [];
for (let i = 0; i < 4; i++) seq.push((await rpc("cad_cloud_begin", { p_sizes: [1000], p_days: 1, p_read: sha(randomBytes(9)), p_delete: sha(randomBytes(9)) }, "192.0.2.8")).reason ?? "ok");
ok(seq.join() === "ok,ok,ok,too-many", `denní počet uložení z jedné adresy (${seq})`);
const t = await save([200000], { ip: "192.0.2.9" });
sql("update cad_cloud_private.settings set max_month_download = 300000, saves_per_client = 20; delete from cad_cloud_private.usage where bucket = 'm'");
const o1 = await rpc("cad_cloud_open", { p_id: t.b.id, p_read: t.read }), o2 = await rpc("cad_cloud_open", { p_id: t.b.id, p_read: t.read });
ok(o1.ok && o2.reason === "traffic", "měsíční strop stahování");
sql("update cad_cloud_private.sets set expires_at = now() - interval '7 hours' where id = '" + t.b.id + "'");
ok((await rpc("cad_cloud_status", {})).reason === "cleanup", "když úklid nechodí, ukládání se samo zastaví");
sql("update cad_cloud_private.settings set enabled = false");
ok((await rpc("cad_cloud_status", {})).reason === "off" && (await save([10])).b.reason === "off", "vypínač v tabulce settings");
ok((await rpc("cad_cloud_begin", { p_sizes: [10], p_days: 1, p_read: "x", p_delete: "y" })).status >= 400, "nesmyslný požadavek odmítnut");
sql("update cad_cloud_private.settings set enabled = true, max_month_download = 2147483648; update cad_cloud_private.sets set expires_at = now(); delete from cad_cloud_private.usage; select cad_cloud_private.sweep()");
ok(await until(() => disk() === 0), "úklid po zkoušce: v úložišti nezůstal žádný soubor");
sql("select cad_cloud_private.sweep()");
// přímé mazání řádků (starý postup) soubor nesmaže – proto úklid přes Storage API
try { sql("set role postgres; delete from storage.objects"); ok(false, "přímé mazání řádků prošlo"); } catch (x) { ok(/direct deletion|not allowed/i.test(String(x.stderr ?? x)), "přímé mazání řádků Supabase odmítá"); }
console.log(bad ? `${bad} chyb` : "vše v pořádku");
process.exit(bad ? 1 : 0);
