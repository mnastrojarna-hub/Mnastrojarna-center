// Vlna 28 (VE28-11): zkušební podoba jádra, která si do druhé paměti („pouzito“) zapisuje, které funkce se opravdu volaly.
// Slouží jen k sestavení seznamu funkcí startu (src/cad/w28start/profil.test.ts), na web se nedostane.
import { HEAD, Reader, parse, readTypes, s, section, sections, str, u, walk } from "./wasm-cteni.mjs";

export function instrument(b) {
  const m = parse(b);
  const out = [HEAD];
  for (const sec of m.sec) {
    const raw = b.subarray(sec.start, sec.end);
    if (sec.id === 5) out.push(section(5, Buffer.from([2, ...raw.subarray(1), 0, ...u(Math.ceil((m.imported + m.code.length) / 65536))])));
    else if (sec.id === 7) {
      const r = new Reader(b, sec.start);
      out.push(section(7, Buffer.concat([Buffer.from(u(r.u() + 1)), b.subarray(r.p, sec.end), Buffer.from([...str("pouzito"), 2, 1])])));
    } else if (sec.id === 10) {
      const parts = [Buffer.from(u(m.code.length))];
      m.code.forEach((f, i) => {
        const mark = Buffer.from([0x41, 0, 0x41, 1, 0x3a, 0x40, 1, ...u(i)]);
        parts.push(Buffer.from(u(f.end - f.start + mark.length)), b.subarray(f.start, f.body), mark, b.subarray(f.body, f.end));
      });
      out.push(section(10, Buffer.concat(parts)));
    } else out.push(section(sec.id, raw));
  }
  return Buffer.concat(out);
}

/**
 * Zkouška, že první část jádra nesahá na data, která přijdou až s druhou: každé čtení a zápis v první části nejdřív ověří adresu
 * (`cold(adresa)` = data druhé části) a při zásahu skončí pádem. Jen pro test.
 */
export function guard(one, codeCount, cold, top) {
  const secs = sections(one);
  const by = (id) => secs.find((x) => x.id === id);
  const types = readTypes(one, by(1));
  const T = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c, v128: 0x7b };
  const kinds = ["i32", "i64", "f32", "f64", "v128"];
  // pomocné funkce: [adresa, posun] → [adresa]; [adresa, hodnota, posun] → [adresa, hodnota]
  const base = types.length;
  const fr = new Reader(one, by(3).start);
  const nf = fr.u();
  const ir = new Reader(one, by(2).start);
  const imported = ir.u();
  const first = imported + nf;
  const storeKind = (op) => (op === 0x36 || op === 0x3a || op === 0x3b ? 0 : op === 0x37 || (op >= 0x3c && op <= 0x3e) ? 1 : op === 0x38 ? 2 : 3);
  const newTypes = [[0x60, 2, T.i32, T.i32, 1, T.i32], ...kinds.map((k) => [0x60, 3, T.i32, T[k], T.i32, 2, T.i32, T[k]])];
  const test = (off) => [0x20, 0, 0x20, ...off, 0x6a, 0x22, off[0] + 1, 0x41, ...s(top), 0x49, 0x04, 0x40, 0x20, off[0] + 1, 0x41, 2, 0x76, 0x2d, 0x40, 1, 0, 0x04, 0x40, 0x00, 0x0b, 0x0b];
  const bodies = [[1, 1, T.i32, ...test([1]), 0x20, 0, 0x0b], ...kinds.map(() => [1, 1, T.i32, ...test([2]), 0x20, 0, 0x20, 1, 0x0b])];
  const tr = new Reader(one, by(1).start);
  tr.u();
  const cr = new Reader(one, by(10).start);
  const nc = cr.u();
  const parts = [Buffer.from(u(nc + bodies.length))];
  for (let i = 0; i < nc; i++) {
    const len = cr.u();
    const start = cr.p;
    const end = start + len;
    for (let k = cr.u(); k > 0; k--) (cr.u(), cr.p++);
    const out = [];
    let p = start;
    if (i < codeCount)
      walk(one, cr.p, end, (k, off, at, _z, op) => {
        if (k !== "offset") return;
        const vec = op === 0xfd ? one[at - 1] : -1; // vektorové instrukce mají číslo v druhém bajtu
        const from = at - (vec < 0 ? 1 : 2);
        const helper = vec < 0 ? (op < 0x36 ? 0 : 1 + storeKind(op)) : vec === 11 || (vec >= 84 && vec <= 91) ? 5 : 0;
        out.push(one.subarray(p, from), Buffer.from([0x41, ...s(off), 0x10, ...u(first + helper)]));
        p = from;
      });
    out.push(one.subarray(p, end));
    const body = Buffer.concat(out);
    parts.push(Buffer.from(u(body.length)), body);
    cr.p = end;
  }
  for (const b of bodies) parts.push(Buffer.from([...u(b.length), ...b]));
  const res = [HEAD];
  for (const sec of secs) {
    const raw = one.subarray(sec.start, sec.end);
    if (sec.id === 1) res.push(section(1, Buffer.concat([Buffer.from(u(types.length + newTypes.length)), one.subarray(tr.p, sec.end), Buffer.from(newTypes.flat())])));
    else if (sec.id === 3) res.push(section(3, Buffer.concat([Buffer.from(u(nf + bodies.length)), one.subarray(fr.p, sec.end), Buffer.from(bodies.flatMap((_, k) => u(base + k)))])));
    else if (sec.id === 5) res.push(section(5, Buffer.from([2, ...raw.subarray(1), 0, ...u(Math.ceil(top / 4 / 65536) + 1)])));
    else if (sec.id === 7) {
      const r = new Reader(one, sec.start);
      res.push(section(7, Buffer.concat([Buffer.from(u(r.u() + 1)), one.subarray(r.p, sec.end), Buffer.from([...str("hlidac"), 2, 1])])));
    } else if (sec.id === 10) res.push(section(10, Buffer.concat(parts)));
    else res.push(section(sec.id, raw));
  }
  const map = new Uint8Array(Math.ceil(top / 4));
  for (let a = 0; a < top; a++) if (cold(a)) map[a >> 2] = 1;
  return { wasm: Buffer.concat(res), map };
}
