#!/usr/bin/env node
/**
 * Zkouška výpočetního serveru doopravdy (vlna 28, SV28): sestavený `server/dist/server.mjs` jako vlastní proces, volání po síti.
 *
 *   node scripts/cad-server-zkouska.mjs [zaklad shoda zatez restart bezpeci mazani mcp] [--uloh 30] [--mista 4] [--json soubor]
 *   shoda s webem: navíc E2E_BASE=http://… (sestavený web) a playwright v NODE_PATH
 *
 * Vše jen místně: dočasné složky, hlášení chyb chodí do vlastního místního příjmu. Ukončuje jen procesy, které sama spustila.
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "server", "dist");
const PARTS = path.join(ROOT, "e2e", "dily-server");
const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
const groups = argv.filter((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--"));
const on = (g) => !groups.length || groups.includes(g);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
let bad = 0;
const ok = (c, text, more = "") => {
  if (!c) bad++;
  console.log(`${c ? "ok  " : "CHYBA"} ${text}${!c && more ? ` – ${String(more).slice(0, 400)}` : ""}`);
  return c;
};

/* ───────── místní příjem hlášení ───────── */
const reports = [];
const sink = http.createServer((q, s) => {
  let b = "";
  q.on("data", (x) => (b += x)).on("end", () => {
    const r = JSON.parse(b);
    reports.push(r);
    s.writeHead(200, { "Content-Type": "application/json" });
    s.end(JSON.stringify({ id: r.p_request_id, status: "received" }));
  });
});
await new Promise((r) => sink.listen(0, "127.0.0.1", r));

/* ───────── server ───────── */
const home = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-server-zk-"));
const work = fs.mkdtempSync("/dev/shm/mcad-zk-");
const LOAD_KEY = crypto.randomBytes(20).toString("hex");
const env = { PATH: process.env.PATH, HOME: home, MCAD_SERVER_HOME: path.join(home, "s"), MCAD_SERVER_AUTH: "mistni", MCAD_SERVER_WORK: work, MCAD_SERVER_MCP: "1", MCAD_SERVER_LOAD_KEY: LOAD_KEY, MCAD_SERVER_SLOTS: String(opt("mista", 4)), MCAD_SERVER_FIRM_SLOTS: "2", MCAD_SERVER_SNAP_S: "1", MCAD_REPORT_URL: `http://127.0.0.1:${sink.address().port}/`, TAJNE: "nesmi-ven" };
let proc = null;
let U = "";
let log = "";
async function start(more = {}) {
  proc = spawn(process.execPath, [path.join(DIST, "server.mjs")], { env: { ...env, MCAD_SERVER_PORT: "0", ...more }, stdio: ["ignore", "pipe", "pipe"] });
  const from = log.length;
  proc.stdout.on("data", (d) => (log += d));
  proc.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 200; i++) {
    const m = /"ev":"posloucha".*?"port":(\d+)/.exec(log.slice(from));
    if (m) return void (U = `http://127.0.0.1:${m[1]}`);
    if (proc.exitCode !== null) break;
    await sleep(100);
  }
  throw new Error(`server se nespustil: ${log.slice(from)}`);
}
const ended = (p) => (p.exitCode !== null || p.signalCode ? Promise.resolve() : new Promise((r) => p.once("exit", r)));
async function stop(sig = "SIGTERM") {
  const p = proc;
  p.kill(sig);
  await ended(p);
}
const addUser = (firm, name, min) =>
  new Promise((done, fail) => {
    const p = spawn(process.execPath, [path.join(DIST, "server.mjs"), "uzivatel", "--firma", firm, "--jmeno", name, ...(min ? ["--minut", String(min)] : [])], { env });
    let o = "";
    p.stdout.on("data", (d) => (o += d));
    p.on("exit", (c) => (c ? fail(new Error("uzivatel")) : done(o.trim())));
  });
const call = async (key, method, p, body, head = {}) => {
  const r = await fetch(U + p, { method, headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...head }, ...(body === undefined ? {} : { body: typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body) }) });
  const b = Buffer.from(await r.arrayBuffer());
  let j = null;
  try {
    j = JSON.parse(b.toString());
  } catch {
    /* soubor */
  }
  return { status: r.status, j, b, head: r.headers };
};
const submit = async (key, body) => {
  const r = await call(key, "POST", "/v1/jobs", body);
  if (r.status !== 201) throw new Error(`příjem: ${r.status} ${r.b.toString().slice(0, 200)}`);
  return r.j;
};
const wait = async (key, id, sec = 600) => {
  for (const end = Date.now() + sec * 1000; Date.now() < end; ) {
    const r = await call(key, "GET", `/v1/jobs/${id}?wait=30`);
    if (r.j?.ended || r.status !== 200) return r.j;
  }
  throw new Error("úloha nedoběhla");
};
const PART = (i) => `nový díl "Tajny-dil-${i}"\nkvádr ${40 + i} 30 10\ndíra 8 skrz v 10 15 v 25 15\nměřit těleso\n`;
/** procesy úlohy: poslední potomek příkazu, který v sobě nese její složku */
const procsOf = (id) => {
  const all = fs.readdirSync("/proc").filter((x) => /^\d+$/.test(x)).flatMap((pid) => {
    try {
      const st = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
      return [{ pid: Number(pid), ppid: Number(st.slice(st.lastIndexOf(")") + 2).split(" ")[1]), cmd: fs.readFileSync(`/proc/${pid}/cmdline`, "utf8") }];
    } catch {
      return [];
    }
  });
  const top = all.filter((p) => p.cmd.includes(`${work}/${id}`));
  const kids = all.filter((p) => top.some((t) => t.pid === p.ppid) && !top.includes(p));
  return { top, kids };
};
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const A = await addUser("firma-alfa", "jana");
const A2 = await addUser("firma-alfa", "karel");
const B = await addUser("firma-beta", "petr");
const C = await addUser("firma-gama", "eva", 3);
await start();

/* ───────── základ ───────── */
if (on("zaklad")) {
  const h = (await call(null, "GET", "/healthz")).j;
  ok(h.ok && h.isolation === "kernel", "server běží a úlohy odděluje jádro systému", JSON.stringify(h));
  const no = [["GET", "/v1/me"], ["GET", "/v1/jobs"], ["POST", "/v1/jobs", PART(1)], ["POST", "/v1/uploads", "x"], ["POST", "/mcp", "{}"], ["GET", "/v1/load"]];
  const st = [];
  for (const [m, p, b] of no) st.push((await call(null, m, p, b)).status, (await call("spatny-klic-spatny-klic", m, p, b)).status);
  ok(st.every((x) => x === 401), "bez přihlášení ani se špatným klíčem nic nepočítá", st.join());
  const j = await submit(A, { script: PART(1), formats: "step,pdf,dxf,mcad" });
  const r = await wait(A, j.id);
  ok(r.status === "done" && r.ok && ["step", "pdf", "dxf", "mcad", "png"].every((f) => r.files.some((x) => x.format === f)), "úloha vrátí STEP, PDF, DXF, MCAD a obrázek", JSON.stringify(r).slice(0, 400));
  let same = true;
  for (const f of r.files) same &&= crypto.createHash("sha256").update((await call(A, "GET", `/v1/jobs/${j.id}/files/${f.n}`)).b).digest("hex") === f.sha256;
  ok(same, "stažené soubory mají uvedený otisk");
  ok((await call(A, "GET", `/v1/jobs/${j.id}/protocol`)).b.toString().startsWith("MCAD/1 OK"), "protokol");
  ok((await call(A, "GET", `/v1/jobs/${j.id}/preview`)).b.subarray(1, 4).toString() === "PNG", "obrázek");
  // nahraný soubor a soubor dřívější úlohy
  const step = r.files.find((f) => f.format === "step");
  const up = (await call(A, "POST", "/v1/uploads", new Uint8Array((await call(A, "GET", `/v1/jobs/${j.id}/files/${step.n}`)).b), { "X-File-Name": encodeURIComponent("dodaný díl.step") })).j;
  const r2 = await wait(A, (await submit(A, { script: 'otevřít "dodaný díl.step"\nměřit těleso\nměřit díry', files: [{ upload: up.id }], formats: "none" })).id);
  ok(r2.ok && r2.result.entries.some((e) => /holes=2/.test(e.text)), "nahraný STEP se otevře a má obě díry", JSON.stringify(r2.result).slice(0, 400));
  const r3 = await wait(A, (await submit(A, { tool: "inspect_step_file", input: { file: "x.step" }, files: [{ name: "x.step", job: j.id, file: step.name }] })).id);
  ok(r3.status === "done", "navázání na soubor dřívější úlohy", JSON.stringify(r3));
  // navazující skript
  const r4 = await wait(A, (await submit(A, { script: "díra 5 skrz v 35 15\nměřit díry", after: j.id, formats: "step" })).id);
  ok(r4.ok && r4.result.entries.some((e) => /holes=3/.test(e.text)), "navazující úloha upraví dřívější model", JSON.stringify(r4.result).slice(0, 400));
  const bad1 = await wait(A, (await submit(A, { script: 'nový díl "X"\nkvádr 1 2\nměřit těleso' })).id);
  ok(bad1.status === "failed" && bad1.reason === "script" && bad1.result.entries.some((e) => e.level === "error" && e.line === 2), "chyba ve skriptu řekne řádek", JSON.stringify(bad1).slice(0, 300));
  ok((await call(C, "GET", "/v1/me")).j.minutes_left === 3, "minuty firmy");
  const c1 = await submit(C, { script: PART(2), formats: "none" });
  ok(c1.minutes_limit === 3, "úloha dostane nejvýš zbývající minuty", c1.minutes_limit);
  const over = await call(C, "POST", "/v1/jobs", { script: PART(2) });
  ok(over.status === 402, "bez minut se nepočítá", over.status);
  await wait(C, c1.id);
  await sleep(300);
  ok((await call(C, "GET", "/v1/me")).j.minutes_left === 2, "nevyužité minuty se vrátí", (await call(C, "GET", "/v1/me")).b);
  const l = (await call(LOAD_KEY, "GET", "/v1/load")).j;
  ok(l.now.people >= 2 && l.now.job_mem_p95_mb > 100 && !JSON.stringify(l).includes("firma-"), "měření zatížení bez názvů", JSON.stringify(l).slice(0, 300));
  ok((await call(A, "GET", "/v1/load")).status === 401, "měření zatížení uživatel nevidí");
  ok((await call(A, "DELETE", `/v1/jobs/${j.id}`)).j.deleted && (await call(A, "GET", `/v1/jobs/${j.id}`)).status === 404, "smazání úlohy");
}

/* ───────── shoda web × CLI × server ───────── */
if (on("shoda")) {
  const names = fs.readdirSync(PARTS).map((f) => f.replace(/\.txt$/, "")).sort();
  // naměřené řádky (objem, plocha, obálka, díry, list) a počet kót listu
  const facts = (entries) => entries.flatMap((e) => (e.level === "measure" ? [e.text.split("\n")[0]] : [])).concat([...new Set(entries.flatMap((e) => /změřeno kót \d+/.exec(e.text)?.[0] ?? []))]);
  let pw = null;
  if (process.env.E2E_BASE) pw = await createRequire(import.meta.url)("playwright").chromium.launch({ args: ["--use-gl=swiftshader"] });
  const rows = [];
  for (const n of names) {
    const script = fs.readFileSync(path.join(PARTS, `${n}.txt`), "utf8");
    const t0 = Date.now();
    const srv = await wait(A, (await submit(A, { script, formats: "step" })).id);
    const tS = (Date.now() - t0) / 1000;
    const dir = path.join(home, `cli-${n}`);
    const t1 = Date.now();
    const cli = await new Promise((done) => {
      const p = spawn(process.execPath, [path.join(DIST, "cad", "mcad.mjs"), "run", path.join(PARTS, `${n}.txt`), "--out", dir, "--formats", "step", "--json"], { env: { PATH: env.PATH, HOME: home, MCAD_REPORT_URL: env.MCAD_REPORT_URL }, stdio: ["ignore", "pipe", "ignore"] });
      let o = "";
      p.stdout.on("data", (d) => (o += d));
      p.on("close", () => done(JSON.parse(o)));
    });
    const tC = (Date.now() - t1) / 1000;
    const a = facts(cli.entries);
    const b = srv.result?.entries ? srv.result.entries : [];
    const vol = (d) => JSON.stringify(d.map((x) => [x.kind, x.volume_mm3, x.bbox, x.faces, x.solids]));
    const sCli = cli.files.find((f) => f.format === "step")?.sha256;
    const sSrv = srv.files.find((f) => f.format === "step")?.sha256;
    const dims = a.filter((x) => /změřeno/.test(x));
    const proto = (await call(A, "GET", `/v1/jobs/${srv.id}/protocol`)).b.toString();
    const srvOk = a.length > 0 && vol(cli.docs) === vol(srv.result.docs) && a.every((x) => facts(b).includes(x) || (/změřeno/.test(x) && proto.includes(x)));
    ok(srvOk, `${n}: server = CLI (objem, obálka, díry, kóty)`, JSON.stringify([a, facts(b)]));
    // sestava nese ve STEPu čas a náhodné značky, otisk se srovnává u dílů
    if (n !== "sestava") ok(!!sCli && sCli === sSrv, `${n}: STEP serveru a CLI je bajt po bajtu stejný`);
    const row = { dil: n, fakta: a.length, server_s: tS, cli_s: tC, kot: dims.join(" ") };
    if (pw) {
      const ctx = await pw.newContext();
      const p = await ctx.newPage();
      await p.goto(`${process.env.E2E_BASE}/cad`, { waitUntil: "load", timeout: 240_000 });
      await p.waitForFunction(() => !!window.mcad && document.body.innerText.includes("OCCT") && !document.body.innerText.includes("Načítám jádro"), null, { timeout: 240_000 });
      const t2 = Date.now();
      const text = await p.evaluate((t) => window.mcad.run(t, { protocol: "full" }), script);
      row.web_s = (Date.now() - t2) / 1000;
      const miss = a.filter((x) => !text.includes(x));
      ok(!miss.length, `${n}: web = CLI`, JSON.stringify([miss, text.slice(0, 1500)]));
      await ctx.close();
    }
    rows.push(row);
  }
  await pw?.close();
  console.table(rows);
  out.shoda = rows;
}

/* ───────── třicet úloh naráz ───────── */
if (on("zatez")) {
  const n = Number(opt("uloh", 30));
  const keys = [A, B, A2];
  const t0 = Date.now();
  // firma alfa pošle většinu napřed: beta na ni nesmí čekat
  const order = Array.from({ length: n }, (_, i) => (i < n * 0.7 ? (i % 2 ? A : A2) : B));
  const ids = [];
  for (const [i, k] of order.entries()) ids.push({ k, id: (await submit(k, { script: PART(i), formats: "step" })).id });
  const sent = (Date.now() - t0) / 1000;
  let peak = 0;
  let most = 0;
  const watch = setInterval(async () => {
    const l = (await call(LOAD_KEY, "GET", "/v1/load").catch(() => null))?.j?.now;
    if (l) most = Math.max(most, l.running);
    let rss = 0;
    for (const { id } of ids) for (const p of procsOf(id).kids) rss += Number(/VmRSS:\s+(\d+)/.exec(fs.existsSync(`/proc/${p.pid}/status`) ? fs.readFileSync(`/proc/${p.pid}/status`, "utf8") : "")?.[1] ?? 0) / 1024;
    peak = Math.max(peak, rss);
  }, 400);
  // jedna zrušená čekající, jedna zrušená rozběhnutá, jedna opakovaně zabitá zvenku
  await call(ids[10].k, "POST", `/v1/jobs/${ids[10].id}/cancel`);
  let kills = 0;
  const victim = ids[5];
  while (kills < 2) {
    const s = (await call(victim.k, "GET", `/v1/jobs/${victim.id}`)).j;
    if (s.ended) break;
    const { kids } = procsOf(victim.id);
    if (s.status === "running" && kids.length && s.attempts === kills + 1) {
      await sleep(600);
      for (const p of procsOf(victim.id).kids) process.kill(p.pid, "SIGKILL");
      kills++;
    }
    await sleep(50);
  }
  const res = [];
  for (const { k, id } of ids) res.push(await wait(k, id));
  clearInterval(watch);
  const total = (Date.now() - t0) / 1000;
  ok(res[5].status === "failed" && res[5].reason === "crash" && res[5].attempts === 2, `spadlá úloha se zkusila znovu a pak skončila jako pád`, JSON.stringify(res[5]).slice(0, 300));
  ok(res[10].status === "cancelled", "zrušená úloha je zrušená");
  const rest = res.filter((_, i) => i !== 5 && i !== 10);
  ok(rest.every((r) => r.status === "done" && r.ok), `ostatních ${rest.length} doběhlo v pořádku`, JSON.stringify(rest.filter((r) => !r.ok)).slice(0, 400));
  ok(rest.every((r) => Math.abs(r.result.docs[0].bbox[1][0] - (40 + res.indexOf(r))) < 1e-6), "každá má svůj vlastní výsledek");
  const firstB = Math.min(...res.filter((_, i) => order[i] === B).map((r) => Date.parse(r.started))) - t0;
  const lastA = Math.max(...res.filter((_, i) => order[i] !== B && i !== 10).map((r) => Date.parse(r.started))) - t0;
  ok(firstB < lastA / 2, "druhá firma nečeká, až první dojde její dávka", `${firstB} / ${lastA}`);
  const sec = rest.map((r) => r.seconds).sort((a, b) => a - b);
  out.zatez = { uloh: n, mist: Number(env.MCAD_SERVER_SLOTS), nejvic_naraz: most, odeslani_s: sent, celkem_s: total, uloha_median_s: sec[sec.length >> 1], uloha_max_s: sec.at(-1), pamet_uloh_spicka_mb: Math.round(peak), pamet_ulohy_max_mb: Math.max(...rest.map((r) => r.peak_mb)), beta_prvni_s: firstB / 1000, server_rss_mb: Math.round(Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${proc.pid}/status`, "utf8"))[1]) / 1024) };
  console.table(out.zatez);
}

/* ───────── pád serveru uprostřed úlohy ───────── */
if (on("restart")) {
  const N = 40;
  const script = ['nový díl "Dlouhy"', `kvádr 400 60 20`, ...Array.from({ length: N }, (_, i) => `díra 5 skrz v ${6 + i * 9} 30\nexport step "krok-${i}"`), "měřit díry"].join("\n");
  const full = await wait(A, (await submit(A, { script, formats: "none" })).id);
  ok(full.ok, "dlouhá úloha bez přerušení", JSON.stringify(full).slice(0, 400));
  const j = await submit(A, { script, formats: "none" });
  const k = await submit(A2, { tool: "export_manufacturing_package", input: { brief: "deska 100 x 60 x 12 z C45, 4 díry Ø9 v rozích 12 mm od krajů" } });
  let line = 0;
  for (let i = 0; i < 600 && line < 45; i++) {
    await sleep(100);
    line = (await call(A, "GET", `/v1/jobs/${j.id}`)).j.progress?.line ?? 0;
  }
  const before = procsOf(j.id);
  await stop("SIGKILL");
  await sleep(500);
  ok(before.kids.length > 0 && before.kids.every((p) => !fs.existsSync(`/proc/${p.pid}`) || /\) Z /.test(fs.readFileSync(`/proc/${p.pid}/stat`, "utf8"))), "s tvrdě ukončeným serverem skončí i jeho úlohy");
  await start();
  let first = Infinity;
  for (let x = {}; !x.ended; await sleep(100)) {
    x = (await call(A, "GET", `/v1/jobs/${j.id}`)).j;
    if (x.attempts === 2 && x.progress?.line) first = Math.min(first, x.progress.line);
  }
  const r = await wait(A, j.id);
  ok(r.ok && r.attempts === 2, "úloha po restartu doběhla sama", JSON.stringify(r).slice(0, 400));
  const rows = (x) => x.files.filter((f) => f.format === "step").map((f) => [f.name, f.sha256]).sort().join("\n");
  ok(r.files.filter((f) => f.format === "step").length === N && rows(r) === rows(full), "všechny soubory jsou stejné jako bez přerušení", `${r.files.length} × ${full.files.length}`);
  ok(r.result.entries.some((e) => e.text.includes(`holes=${N}`)), "počet děr sedí");
  // program ukládá bod nejvýš po 5 s, server ho pak převezme: ztratí se jen poslední vteřiny, začátek se znovu nepočítá
  ok(first > 10, "po restartu se nepočítalo od začátku", `řádek ${first}`);
  const rk = await wait(A2, k.id);
  ok(rk.ok && rk.result.status === "done", "výrobní balík po restartu doběhl", JSON.stringify(rk).slice(0, 500));
  // řádné vypnutí uprostřed úlohy
  const m = await submit(A, { script, formats: "none" });
  for (let i = 0; i < 600 && ((await call(A, "GET", `/v1/jobs/${m.id}`)).j.progress?.line ?? 0) < 45; i++) await sleep(100);
  const t0 = Date.now();
  await stop();
  const off = (Date.now() - t0) / 1000;
  await start();
  const rm = await wait(A, m.id);
  ok(rm.ok && rows(rm) === rows(full), "po řádném vypnutí také", JSON.stringify(rm).slice(0, 300));
  out.restart = { cela_s: full.seconds, druhe_spusteni_s: r.seconds, pad_na_radku: line, pokracuje_od_radku: first, vypnuti_s: off, po_vypnuti_s: rm.seconds };
  console.table(out.restart);
}

/* ───────── cizí úlohy, soubory serveru, síť ───────── */
if (on("bezpeci")) {
  const j = await submit(A, { script: PART(777), formats: "step" });
  const r = await wait(A, j.id);
  const st = [];
  for (const k of [B, A2]) for (const [m, p, b] of [["GET", ""], ["GET", "/protocol"], ["GET", "/preview"], ["GET", "/files/0"], ["POST", "/cancel"], ["DELETE", ""]]) st.push((await call(k, m, `/v1/jobs/${j.id}${p}`, b)).status);
  ok(st.every((x) => x === 404), "cizí úlohu nejde číst, zrušit ani smazat (jiná firma i kolega)", st.join());
  ok(!(await call(B, "GET", "/v1/jobs")).b.toString().includes(j.id), "cizí úloha není v seznamu");
  const up = (await call(A, "POST", "/v1/uploads", "tajny obsah", { "X-File-Name": "a.step" })).j;
  const steal = [{ after: j.id }, { files: [{ name: "a.step", upload: up.id }] }, { files: [{ name: "a.step", job: j.id, file: r.files[0].name }] }];
  const s2 = [];
  for (const x of steal) s2.push((await call(B, "POST", "/v1/jobs", { script: "měřit těleso", ...x })).status);
  ok(s2.every((x) => x === 404), "na cizí úlohu ani soubor nejde navázat", s2.join());
  const names = ["../x.step", "/etc/passwd", "a/b.step", ".mcad-zakazka.json", "a\\b.step", "-o", "x\u0000.step", ""];
  const s3 = [];
  for (const name of names) s3.push((await call(A, "POST", "/v1/jobs", { script: "stav", files: [{ name, data: "eA==" }] })).status);
  ok(s3.every((x) => x === 400), "název souboru s cestou se odmítne", s3.join());
  for (const f of ["/etc/passwd", "../../../../etc/passwd", path.join(home, "s", "klic"), `${work}/../../etc/passwd`, "/proc/1/environ"]) {
    const x = await wait(A, (await submit(A, { script: `otevřít "${f}"\nstav`, formats: "none" })).id);
    const all = JSON.stringify(x) + (await call(A, "GET", `/v1/jobs/${x.id}/protocol`)).b;
    ok(!x.ok && !/root:|nesmi-ven/.test(all), `skript neotevře ${f.slice(0, 40)}`, all.slice(0, 300));
  }
  const t = (await call(A, "POST", "/v1/jobs", { tool: "inspect_step_file", input: { file: "/etc/passwd" } })).status;
  ok(t === 400, "ani nástroj", t);
  // co je na disku a v záznamu
  const data = walk(path.join(home, "s", "data"));
  const open = data.filter((f) => /Tajny-dil|firma-beta|ISO-10303|nový díl|kvádr/.test(fs.readFileSync(f).toString("latin1") + fs.readFileSync(f, "utf8")) && !/minuty\.json$/.test(f));
  ok(data.length > 5 && !open.length, `na disku nejsou názvy ani obsah (${data.length} souborů)`, open.join());
  ok(!/Tajny|firma-|jana|otevřít|passwd/.test(log), "v záznamu provozu nejsou názvy, firmy ani obsah");
  ok(!fs.readdirSync(work).some((d) => d.startsWith("S-")), "po úlohách nezůstala pracovní složka", fs.readdirSync(work).join());
}

/* ───────── mazání po lhůtě ───────── */
if (on("mazani")) {
  await stop();
  await start({ MCAD_SERVER_KEEP_HOURS: "0.002" });
  const j = await submit(B, { script: PART(5), formats: "step" });
  await wait(B, j.id);
  const file = () => walk(path.join(home, "s", "data", "firmy")).filter((f) => f.includes(j.id)).length;
  const before = file();
  await sleep(8000);
  await stop();
  await start();
  ok(before > 0 && !file() && (await call(B, "GET", `/v1/jobs/${j.id}`)).status === 404, "po lhůtě úloha i její soubory zmizí z disku");
}

/* ───────── MCP ───────── */
if (on("mcp")) {
  const rpc = (key, method, params) => call(key, "POST", "/mcp", { jsonrpc: "2.0", id: 1, method, params }, { "Content-Type": "application/json", Accept: "application/json", "Accept-Language": "cs" });
  const tools = (await rpc(A, "tools/list")).j.result.tools.map((t) => t.name);
  ok(tools.includes("export_manufacturing_package") && tools.includes("run") && tools.includes("stav"), "nástroje plného režimu", tools.join());
  const r = (await rpc(A, "tools/call", { name: "create_3d_cad_model", arguments: { brief: "deska 100 x 60 x 12 z C45, 4 díry Ø9 v rozích 12 mm od krajů" } })).j.result;
  ok(!r.isError && r.content.some((c) => c.type === "image") && /HOTOVO/.test(r.content[0].text) && r.structuredContent.files.some((f) => f.format === "step"), "nástroj vrátí model s obrázkem, protokolem a soubory", JSON.stringify(r).slice(0, 400));
  const url = r.structuredContent.files.find((f) => f.format === "step").url.replace(/^http:\/\/[^/]+/, U);
  const got = await fetch(url);
  ok(got.status === 200 && (await got.text()).startsWith("ISO-10303-21"), "odkaz ke stažení funguje bez přihlášení");
  const cut = [url.slice(0, -1) + (url.endsWith("A") ? "B" : "A"), url.replace(/\.(\d+)\.(\d{10})\./, ".0.$2."), url.replace(/\.(\d{10})\./, ".9999999999.")].filter((x) => x !== url);
  const s = [];
  for (const u of cut) s.push((await fetch(u)).status);
  ok(s.every((x) => x === 404), "pozměněný odkaz neplatí", s.join());
  const x = (await rpc(B, "tools/call", { name: "stav", arguments: { job: r.structuredContent.id } })).j.result;
  ok(x.isError && x.structuredContent.code === "gone", "cizí úlohu MCP nevydá");
  await stop();
  await start({ MCAD_SERVER_MCP: "" });
  ok((await rpc(A, "tools/list")).status === 404, "bez nastavení serveru plný režim není");
}

await stop();
const q = path.join(home, "s", "data", "hlaseni.json");
const queued = fs.existsSync(q) ? JSON.parse(fs.readFileSync(q, "utf8")) : [];
const all = JSON.stringify([reports, queued]);
if (on("zatez")) ok(all.includes("server.job-crash"), "spadlá úloha se nahlásila do místního příjmu");
ok(!/Tajny-dil|firma-|passwd/.test(all), `hlášení chyb (${reports.length} odeslaných, ${queued.length} čeká) nenesou názvy`, all.slice(0, 300));
sink.close();
for (const d of [home, work]) fs.rmSync(d, { recursive: true, force: true });
if (opt("json")) fs.writeFileSync(opt("json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(bad ? `CHYB: ${bad}` : "VŠE V POŘÁDKU");
process.exitCode = bad ? 1 : 0;
