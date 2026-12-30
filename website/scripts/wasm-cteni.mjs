// Vlna 28 (VE28-11): čtení a psaní binárního wasm – jen to, co potřebuje rozdělení jádra (rozdel-wasm.mjs) a záznam použitých
// funkcí (profil-jadra.mjs). Neznámá instrukce nebo oddíl = chyba (jádro pak zůstane nerozdělené), nikdy tichý odhad.

export class Reader {
  constructor(b, p = 0) {
    this.b = b;
    this.p = p;
  }
  u() {
    let r = 0;
    let m = 1;
    for (;;) {
      const x = this.b[this.p++];
      r += (x & 127) * m;
      if (x < 128) return r;
      m *= 128;
    }
  }
  /** LEB se znaménkem do 32 bitů jako číslo bez znaménka (adresa) */
  s32() {
    let r = 0;
    let s = 0;
    for (;;) {
      const x = this.b[this.p++];
      r |= (x & 127) << s;
      s += 7;
      if (x < 128) return (s < 32 && x & 64 ? r | (-1 << s) : r) >>> 0;
    }
  }
  skip() {
    while (this.b[this.p++] > 127);
  }
  name() {
    const n = this.u();
    this.p += n;
    return Buffer.from(this.b.buffer, this.b.byteOffset + this.p - n, n).toString("utf8");
  }
}

export const u = (n) => {
  const o = [];
  do {
    const x = n % 128;
    n = Math.floor(n / 128);
    o.push(n ? x | 128 : x);
  } while (n);
  return o;
};
/** i32.const: LEB se znaménkem */
export const s = (n) => {
  n |= 0;
  const o = [];
  for (;;) {
    const x = n & 127;
    n >>= 7;
    if ((n === 0 && !(x & 64)) || (n === -1 && x & 64)) return [...o, x];
    o.push(x | 128);
  }
};
export const str = (t) => {
  const b = Buffer.from(t);
  return [...u(b.length), ...b];
};
export const section = (id, body) => Buffer.concat([Buffer.from([id, ...u(body.length)]), body]);
export const HEAD = Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);

/** oddíly souboru: číslo, poloha obsahu */
export function sections(b) {
  if (!HEAD.equals(b.subarray(0, 8))) throw new Error("není wasm");
  const r = new Reader(b, 8);
  const out = [];
  while (r.p < b.length) {
    const id = r.b[r.p++];
    const len = r.u();
    out.push({ id, start: r.p, end: r.p + len });
    r.p += len;
  }
  return out;
}

const VAL = new Set([0x7f, 0x7e, 0x7d, 0x7c, 0x7b, 0x70, 0x6f, 0x69]);
function valtype(r) {
  const x = r.b[r.p++];
  if (!VAL.has(x)) throw new Error(`neznámý typ ${x.toString(16)}`);
  return x;
}

export function readTypes(b, sec) {
  const r = new Reader(b, sec.start);
  return Array.from({ length: r.u() }, () => {
    if (r.b[r.p++] !== 0x60) throw new Error("typ není funkce");
    const list = () => Array.from({ length: r.u() }, () => valtype(r));
    return { params: list(), results: list() };
  });
}

function memarg(r) {
  const a = r.u();
  if (a & 64) r.u();
  return r.u();
}

/**
 * Projde tělo jedné funkce (za deklarací proměnných) a hlásí odkazy: `on(druh, hodnota, začátek, konec)`,
 * druh = call | func | const (číslo v i32.const) | offset (posun čtení a zápisu). Vrací polohu za poslední instrukcí.
 */
export function walk(b, start, end, on) {
  const r = new Reader(b, start);
  const block = () => {
    const x = b[r.p];
    if (x === 0x40 || VAL.has(x)) r.p++;
    else r.skip();
  };
  while (r.p < end) {
    const op = b[r.p++];
    if (op >= 0x45 && op <= 0xc4) continue;
    if (op >= 0x28 && op <= 0x3e) {
      const at = r.p;
      on("offset", memarg(r), at, r.p, op);
      continue;
    }
    switch (op) {
      case 0x00: case 0x01: case 0x05: case 0x0b: case 0x0f: case 0x19: case 0x1a: case 0x1b: case 0xd1: case 0x0a:
        break;
      case 0x02: case 0x03: case 0x04: case 0x06:
        block();
        break;
      case 0x07: case 0x08: case 0x09: case 0x0c: case 0x0d: case 0x18: case 0x20: case 0x21: case 0x22: case 0x23: case 0x24: case 0x25: case 0x26: case 0x3f: case 0x40: case 0x42: case 0xd0:
        r.skip();
        break;
      case 0x0e:
        for (let n = r.u(); n >= 0; n--) r.skip();
        break;
      case 0x10: case 0x12: case 0xd2: {
        const at = r.p;
        on(op === 0xd2 ? "func" : "call", r.u(), at, r.p, op);
        break;
      }
      case 0x11: case 0x13:
        r.skip();
        r.skip();
        break;
      case 0x1c:
        for (let n = r.u(); n > 0; n--) valtype(r);
        break;
      case 0x1f: // try_table
        block();
        for (let n = r.u(); n > 0; n--) {
          const k = b[r.p++];
          if (k < 2) r.skip();
          r.skip();
        }
        break;
      case 0x41: {
        const at = r.p;
        on("const", r.s32(), at, r.p, op);
        break;
      }
      case 0x43:
        r.p += 4;
        break;
      case 0x44:
        r.p += 8;
        break;
      case 0xfc: {
        const x = r.u();
        if (x < 8) break;
        if (x === 10) r.p += 2;
        else if (x === 11) r.p += 1;
        else throw new Error(`neznámá instrukce fc ${x}`);
        break;
      }
      case 0xfd: {
        const x = r.u();
        if (x <= 11 || x === 92 || x === 93) {
          const at = r.p;
          on("offset", memarg(r), at, r.p, op);
        } else if (x === 12 || x === 13) r.p += 16;
        else if (x >= 21 && x <= 34) r.p++;
        else if (x >= 84 && x <= 91) {
          const at = r.p;
          on("offset", memarg(r), at, r.p, op);
          r.p++;
        } else if (x > 255) throw new Error(`neznámá instrukce fd ${x}`);
        break;
      }
      default:
        throw new Error(`neznámá instrukce ${op.toString(16)}`);
    }
  }
  if (r.p !== end) throw new Error("tělo funkce nesedí s délkou");
}

/** celý modul rozebraný na to, co rozdělení potřebuje */
export function parse(b) {
  const sec = sections(b);
  const by = (id) => sec.find((x) => x.id === id);
  const types = readTypes(b, by(1));
  let r = new Reader(b, by(2).start);
  let imported = 0;
  const funcType = [];
  for (let n = r.u(); n > 0; n--) {
    r.name();
    r.name();
    if (b[r.p++] !== 0) throw new Error("jádro má jiný než funkční import");
    funcType.push(r.u());
    imported++;
  }
  r = new Reader(b, by(3).start);
  for (let n = r.u(); n > 0; n--) funcType.push(r.u());
  r = new Reader(b, by(10).start);
  const code = [];
  for (let n = r.u(); n > 0; n--) {
    const len = r.u();
    const start = r.p;
    const end = start + len;
    for (let k = r.u(); k > 0; k--) {
      r.u();
      valtype(r);
    }
    code.push({ start, body: r.p, end });
    r.p = end;
  }
  r = new Reader(b, by(9).start);
  const elems = [];
  for (let n = r.u(); n > 0; n--) {
    if (r.u() !== 0 || b[r.p++] !== 0x41) throw new Error("neznámý druh tabulky funkcí");
    const at = r.s32();
    if (b[r.p++] !== 0x0b) throw new Error("tabulka funkcí");
    elems.push({ at, funcs: Array.from({ length: r.u() }, () => r.u()) });
  }
  r = new Reader(b, by(11).start);
  const data = [];
  for (let n = r.u(); n > 0; n--) {
    if (r.u() !== 0 || b[r.p++] !== 0x41) throw new Error("neznámý druh dat");
    const at = r.s32();
    if (b[r.p++] !== 0x0b) throw new Error("data");
    const len = r.u();
    data.push({ at, bytes: b.subarray(r.p, r.p + len) });
    r.p += len;
  }
  r = new Reader(b, by(7).start);
  const exports = [];
  for (let n = r.u(); n > 0; n--) exports.push({ name: r.name(), kind: b[r.p++], index: r.u() });
  return { b, sec, by, types, imported, funcType, code, elems, data, exports };
}
