// Vlna 28 (VE28-11): jádro CADu rozdělené na dvě části. Prvních pár těles (kvádr, válec, vysunutá skica) potřebuje asi dvacetinu
// jádra, zbytek (díry, zaoblení, STEP, výkresy…) se stahuje hned za ním. Seznam funkcí první části je src/cad/w28start/funkce-startu.json
// (sestaví ho profil.test.ts podle skutečných běhů). Program jádra se nemění: každá funkce má stejné tělo, jen je v první, nebo ve druhé
// části. Místo chybějící funkce je v první části náhrada, která si druhou část vyžádá a pak zavolá pravou funkci.
import crypto from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HEAD, Reader, parse, s, section, str, u, walk } from "./wasm-cteni.mjs";

/** o kolik bajtů za adresou, kterou první část zná, se data ještě považují za potřebná (konec tabulky z programu poznat nejde) */
const DATA_REACH = 4096;
const DATA_BEFORE = 128;
/** malé funkce první části má i druhá část u sebe, ať se za nimi nemusí volat přes hranici */
const COPY_MAX = 400;
const MODULE = "a";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIST = path.join(HERE, "../src/cad/w28start/funkce-startu.json");
export const CORE = path.join(HERE, "../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const sha = (...x) => x.reduce((h, y) => h.update(y), crypto.createHash("sha256")).digest("hex");

/** seznam funkcí první části; null = seznam je od jiného jádra (rozdělení se pak nedělá, web jede s celým jádrem) */
export function readList(file = LIST, wasm = CORE) {
  if (!existsSync(file) || !existsSync(wasm)) return null;
  const x = JSON.parse(readFileSync(file, "utf8"));
  if (x.jadro !== sha(readFileSync(wasm))) return null;
  let at = 0;
  return x.funkce.map((d) => (at += d));
}
/** čísla se zapisují jako rozdíly od předchozího – soubor je menší */
export function writeList(file, wasm, list) {
  const sorted = [...new Set(list)].sort((a, b) => a - b);
  writeFileSync(file, JSON.stringify({ jadro: sha(readFileSync(wasm)), funkce: sorted.map((n, i) => n - (i ? sorted[i - 1] : 0)) }) + "\n");
}
/** otisk obou částí pro jejich název (jádro, seznam i způsob rozdělení); prázdný = nerozděluje se */
export function partsStamp() {
  if (!readList()) return "";
  return sha(readFileSync(LIST), readFileSync(fileURLToPath(import.meta.url)), readFileSync(path.join(HERE, "wasm-cteni.mjs"))).slice(0, 10);
}

/** data (oblasti paměti), na která se první část podle svých adres a ukazatelů v datech může dostat */
function reachable(m, first) {
  const top = Math.max(...m.data.map((d) => d.at + d.bytes.length));
  const mem = Buffer.alloc(top + 4);
  let low = Infinity;
  for (const d of m.data) {
    d.bytes.copy(mem, d.at);
    low = Math.min(low, d.at);
  }
  const keep = new Uint8Array(top);
  const seen = new Set();
  const queue = [];
  const add = (v) => {
    if (v < low || v >= top || seen.has(v)) return;
    seen.add(v);
    queue.push(v);
  };
  for (const i of first) walk(m.b, m.code[i].body, m.code[i].end, (k, v) => (k === "const" || k === "offset") && add(v));
  for (let a = queue.pop(); a !== undefined; a = queue.pop()) {
    const from = Math.max(low, a - DATA_BEFORE);
    const to = Math.min(top, a + DATA_REACH);
    for (let x = from & ~3; x < to; x += 4) {
      if (keep[x]) continue;
      keep.fill(1, x, x + 4);
      const v = mem.readUInt32LE(x);
      if (v > 4096 && v % 4 === 0) add(v);
    }
  }
  return keep;
}

/** úseky dat, kde `keep` má hodnotu `want` */
function dataSection(m, keep, want) {
  const parts = [];
  let n = 0;
  for (const d of m.data)
    for (let x = 0; x < d.bytes.length; ) {
      let y = x;
      while (y < d.bytes.length && keep[d.at + y] === keep[d.at + x]) y++;
      if (keep[d.at + x] === want) {
        parts.push(Buffer.from([0, 0x41, ...s(d.at + x), 0x0b, ...u(y - x)]), d.bytes.subarray(x, y));
        n++;
      }
      x = y;
    }
  return section(11, Buffer.concat([Buffer.from(u(n)), ...parts]));
}

/**
 * `list` = čísla funkcí (bez importovaných) první části. Vrací obě části; `hot` a `cold` = úseky paměti pro kontrolu v testu.
 */
export function split(b, list) {
  const m = parse(b);
  const N = m.imported;
  const total = N + m.code.length;
  const first = new Set(list);
  for (const i of first) if (!(i >= 0 && i < m.code.length)) throw new Error("seznam funkcí nepatří k tomuto jádru");
  const late = (f) => f >= N && !first.has(f - N);

  // --- první část ---
  const table = m.elems[0];
  if (m.elems.length !== 1) throw new Error("jádro má víc tabulek funkcí");
  const tabR = new Reader(b, m.by(4).start);
  if (tabR.u() !== 1 || b[tabR.p++] !== 0x70 || b[tabR.p++] !== 1) throw new Error("neznámá tabulka funkcí");
  const size = tabR.u();
  const loadSlot = size;
  const need = new Set(table.funcs.filter(late));
  for (const e of m.exports) if (e.kind === 0 && late(e.index)) need.add(e.index);
  for (const i of first) walk(b, m.code[i].body, m.code[i].end, (k, v) => (k === "call" || k === "func") && late(v) && need.add(v));
  const stubs = [...need].sort((x, y) => x - y);
  const slotOf = new Map(stubs.map((f, i) => [f, size + 1 + i]));
  const tableSize = size + 1 + stubs.length;
  const voidType = m.types.findIndex((t) => !t.params.length && !t.results.length);

  // --- co druhá část potřebuje z první ---
  const copy = new Set([...first].filter((i) => m.code[i].end - m.code[i].start <= COPY_MAX));
  const inSecond = [];
  for (let i = 0; i < m.code.length; i++) if (!first.has(i) || copy.has(i)) inSecond.push(i);
  const uses = new Set();
  const local = new Set(inSecond.map((i) => i + N));
  for (const i of inSecond) walk(b, m.code[i].body, m.code[i].end, (k, v) => (k === "call" || k === "func") && !local.has(v) && uses.add(v));
  const taken = [...uses].sort((x, y) => x - y);
  const nameOf = (f) => `_${f.toString(36)}`;

  const keep = reachable(m, first);
  const raw = (id) => section(id, b.subarray(m.by(id).start, m.by(id).end));
  const TRAP = Buffer.from([3, 0, 0x00, 0x0b]);
  const code1 = [Buffer.from(u(m.code.length + 1))];
  m.code.forEach((f, i) => {
    if (first.has(i)) return code1.push(Buffer.from(u(f.end - f.start)), b.subarray(f.start, f.end));
    const slot = slotOf.get(i + N);
    if (slot === undefined) return code1.push(TRAP);
    const t = m.funcType[i + N];
    const body = [0, 0x10, ...u(total)];
    m.types[t].params.forEach((_, k) => body.push(0x20, ...u(k)));
    body.push(0x41, ...s(slot), 0x11, ...u(t), 0, 0x0b);
    code1.push(Buffer.from([...u(body.length), ...body]));
  });
  // poslední funkce: dokud druhá část není, je v $h místo v tabulce, kde ji program stránky vyžádá; potom 0
  const ask = [0, 0x23, 1, 0x04, 0x40, 0x23, 1, 0x11, ...u(voidType), 0, 0x0b, 0x0b];
  code1.push(Buffer.from([...u(ask.length), ...ask]));

  const funcs = new Reader(b, m.by(3).start);
  const nf = funcs.u();
  const glob = new Reader(b, m.by(6).start);
  if (glob.u() !== 1) throw new Error("jádro má jiný počet globálních proměnných");
  const ex = new Reader(b, m.by(7).start);
  const ne = ex.u();
  const extra = [
    [...str("$g"), 3, 0],
    [...str("$h"), 3, 1],
    ...taken.map((f) => [...str(nameOf(f)), 0, ...u(f)]),
  ];
  const one = Buffer.concat([
    HEAD,
    raw(1),
    raw(2),
    section(3, Buffer.concat([Buffer.from(u(nf + 1)), b.subarray(funcs.p, m.by(3).end), Buffer.from(u(voidType))])),
    section(4, Buffer.from([1, 0x70, 1, ...u(tableSize), ...u(tableSize)])),
    raw(5),
    raw(13),
    section(6, Buffer.concat([Buffer.from([2]), b.subarray(glob.p, m.by(6).end), Buffer.from([0x7f, 1, 0x41, ...s(loadSlot), 0x0b])])),
    section(7, Buffer.concat([Buffer.from(u(ne + extra.length)), b.subarray(ex.p, m.by(7).end), Buffer.from(extra.flat())])),
    raw(9),
    section(10, Buffer.concat(code1)),
    dataSection(m, keep, 1),
  ]);

  // --- druhá část ---
  const exportName = (kind) => m.exports.find((e) => e.kind === kind).name;
  const tag = new Reader(b, m.by(13).start);
  if (tag.u() !== 1) throw new Error("jádro má jiný počet výjimek");
  const mem = b.subarray(m.by(5).start + 1, m.by(5).end);
  const imp = (name, ...d) => [...str(MODULE), ...str(name), ...d];
  const imports = [
    ...taken.map((f) => imp(nameOf(f), 0, ...u(m.funcType[f]))),
    imp(exportName(1), 1, 0x70, 1, ...u(tableSize), ...u(tableSize)),
    imp(exportName(2), 2, ...mem),
    imp("$g", 3, 0x7f, 1),
    imp(exportName(4), 4, ...b.subarray(tag.p, m.by(13).end)),
  ];
  const at = new Map(taken.map((f, i) => [f, i]));
  inSecond.forEach((i, k) => at.set(i + N, taken.length + k));
  const code2 = [Buffer.from(u(inSecond.length))];
  for (const i of inSecond) {
    const f = m.code[i];
    const parts = [];
    let p = f.start;
    walk(b, f.body, f.end, (k, v, a, z) => {
      if (k !== "call" && k !== "func") return;
      parts.push(b.subarray(p, a), Buffer.from(u(at.get(v))));
      p = z;
    });
    parts.push(b.subarray(p, f.end));
    const body = Buffer.concat(parts);
    code2.push(Buffer.from(u(body.length)), body);
  }
  // pravé funkce na místa náhrad i do původní tabulky (volání přes tabulku pak jde rovnou)
  const runs = [];
  const put = (slot, f) => {
    const last = runs.at(-1);
    if (last && last.at + last.f.length === slot) last.f.push(at.get(f));
    else runs.push({ at: slot, f: [at.get(f)] });
  };
  table.funcs.forEach((f, i) => local.has(f) && put(table.at + i, f));
  stubs.forEach((f) => put(slotOf.get(f), f));
  const two = Buffer.concat([
    HEAD,
    raw(1),
    section(2, Buffer.from([...u(imports.length), ...imports.flat()])),
    section(3, Buffer.from([...u(inSecond.length), ...inSecond.flatMap((i) => u(m.funcType[i + N]))])),
    section(9, Buffer.from([...u(runs.length), ...runs.flatMap((r) => [0, 0x41, ...s(r.at), 0x0b, ...u(r.f.length), ...r.f.flatMap((x) => u(x))])])),
    section(10, Buffer.concat(code2)),
    dataSection(m, keep, 0),
  ]);
  return { one, two, keep, info: { first: first.size, stubs: stubs.length, taken: taken.length, copy: copy.size, functions: m.code.length } };
}
