/**
 * VE28-15: úspornější zápis STEP. Zapisovač OCCT píše každý bod, směr a křivku znovu při každém použití (tatáž řada děr má v
 * souboru tentýž obraz na ploše stokrát), zalamuje každý bod do dvou řádků a čísla píše s exponentem. Obsah souboru přitom
 * zůstane stejný, když se shodné pomocné záznamy zapíšou jednou a ostatní na ně odkážou.
 *
 * Sdílí se jen geometrie bez vlastní totožnosti: body, směry, vektory, přímky, kružnice, spline křivky, umístění ve 2D a obrazy
 * křivek v parametrech ploch s jejich kontextem. Plochy, vrcholy, hrany, smyčky, prostorová umístění a výrobky zůstávají po
 * jednom – čtečky podle nich poznávají šev, stavbu tělesa a sestavu. Hodnoty čísel se nemění (jen zápis `3.5E+03` → `3500.`);
 * souřadnice pod 1e-13 je šum výpočtu a zapíše se jako 0.
 */
const [HASH, QUOTE, SEMI, EQ, OPEN, CLOSE, COMMA, DOT, ZERO, NINE, MINUS, PLUS, NL, BIG_E] = [35, 39, 59, 61, 40, 41, 44, 46, 48, 57, 45, 43, 10, 69];
/** délka řádku, po které se zalomí za čárkou (dlouhé řádky některé čtečky nezvládnou) */
const LINE = 72;

/** pořadí sdílení: záznam smí odkazovat jen na nižší stupně */
const LEVEL: readonly (readonly [string, number])[] = [
  ["CARTESIAN_POINT(", 1],
  ["DIRECTION(", 1],
  ["(GEOMETRIC_REPRESENTATION_CONTEXT(2)", 1],
  ["VECTOR(", 2],
  ["AXIS2_PLACEMENT_2D(", 2],
  ["LINE(", 3],
  ["CIRCLE(", 3],
  ["ELLIPSE(", 3],
  ["B_SPLINE_CURVE_WITH_KNOTS(", 3],
  ["(BOUNDED_CURVE(", 3],
  ["DEFINITIONAL_REPRESENTATION(", 4],
];
const HEADS = LEVEL.map(([s, n]) => [Uint8Array.from(s, (c) => c.charCodeAt(0)), n] as const);

const digit = (c: number) => c >= ZERO && c <= NINE;

/** Zapíše číslo s exponentem kratším způsobem; `from`–`to` = mantisa v `b`, `exp` = exponent. Vrátí nový konec, nebo -1. */
function shortNumber(b: Uint8Array, from: number, to: number, exp: number, point: boolean): number {
  const neg = b[from] === MINUS ? 1 : 0;
  const d0 = from + neg;
  if (!digit(b[d0]) || b[d0 + 1] !== DOT) return -1;
  if (point && exp <= -14) {
    b[from] = ZERO;
    b[from + 1] = DOT;
    return from + 2;
  }
  const n = to - d0 - 1; // počet číslic mantisy
  if (exp > 0 && exp <= n + 2) {
    // desetinná čárka o `exp` míst doprava
    for (let i = 0; i < exp; i++) b[d0 + 1 + i] = d0 + 2 + i < to ? b[d0 + 2 + i] : ZERO;
    b[d0 + 1 + exp] = DOT;
    return Math.max(to, d0 + 2 + exp);
  }
  if (exp < 0 && exp >= -3) {
    const first = b[d0];
    b.copyWithin(d0 + 2 - exp, d0 + 2, to);
    b[d0] = ZERO;
    b.fill(ZERO, d0 + 2, d0 + 1 - exp);
    b[d0 + 1 - exp] = first;
    return to - exp;
  }
  return exp === 0 ? to : -1;
}

const text = (b: Uint8Array, s: number, e: number): string => {
  let out = "";
  for (let i = s; i < e; i += 0x4000) out += String.fromCharCode(...b.subarray(i, Math.min(e, i + 0x4000)));
  return out;
};

function find(b: Uint8Array, what: string, from: number, last = false): number {
  const w = Array.from(what, (c) => c.charCodeAt(0));
  const hit = (i: number) => w.every((c, k) => b[i + k] === c);
  if (last) {
    for (let i = b.length - w.length; i >= from; i--) if (hit(i)) return i;
  } else for (let i = from; i <= b.length - w.length; i++) if (hit(i)) return i;
  return -1;
}

/** Tentýž soubor STEP úsporněji; neznámý zápis vrátí beze změny. */
export function compactStep(src: Uint8Array): Uint8Array {
  const data = find(src, "DATA;", 0);
  const end = find(src, "ENDSEC;", 0, true);
  if (data < 0 || end < data) return src;
  let start = data + 5;

  // 1. záznamy bez mezer a zalomení, čísla kratším zápisem (vždy se vejdou do původní délky)
  const b = new Uint8Array(end - start + 16);
  let cap = 1 << 12;
  let from = new Int32Array(cap);
  let to = new Int32Array(cap);
  let ids = new Int32Array(cap);
  let level = new Uint8Array(cap);
  let n = 0;
  let w = 0;
  let maxId = 0;
  while (start < end) {
    while (start < end && src[start] <= 32) start++;
    if (start >= end) break;
    if (src[start] !== HASH) return src;
    let id = 0;
    for (start++; digit(src[start]); start++) id = id * 10 + src[start] - ZERO;
    while (src[start] <= 32) start++;
    if (src[start++] !== EQ || !(id > 0) || id > 0x3fffffff) return src;
    if (n === cap) {
      cap *= 2;
      const grow = (a: Int32Array<ArrayBuffer>) => {
        const x = new Int32Array(cap);
        x.set(a);
        return x;
      };
      [from, to, ids] = [grow(from), grow(to), grow(ids)];
      const l = new Uint8Array(cap);
      l.set(level);
      level = l;
    }
    from[n] = w;
    let str = false;
    let lvl = -1;
    let num = w; // začátek posledního čísla
    for (; start < end; start++) {
      const c = src[start];
      if (str) {
        // řetězec přes konec řádku: zalomení do hodnoty nepatří
        if (c === NL || c === 13) continue;
        b[w++] = c;
        if (c === QUOTE) str = false;
        continue;
      }
      if (c <= 32) continue;
      if (c === SEMI) break;
      if (c === QUOTE) str = true;
      else if (c === OPEN && lvl < 0 && w > from[n]) {
        lvl = 0;
        for (const [h, l] of HEADS) if (h[0] === b[from[n]] && b[from[n]] !== OPEN && h.length === w - from[n] + 1 && h.every((x, i) => (i < h.length - 1 ? b[from[n] + i] === x : true))) lvl = l;
      } else if (c === BIG_E && (src[start + 1] === PLUS || src[start + 1] === MINUS) && (digit(b[w - 1]) || b[w - 1] === DOT)) {
        let j = start + 2;
        let e = 0;
        for (; digit(src[j]); j++) e = e * 10 + src[j] - ZERO;
        const at = shortNumber(b, num, w, src[start + 1] === MINUS ? -e : e, lvl === 1 && b[from[n]] === 67);
        if (at >= 0) {
          w = at;
          start = j - 1;
          continue;
        }
      }
      b[w++] = c;
      if (c === COMMA || c === OPEN) num = w;
      // „-0.“ je nula
      if ((c === COMMA || c === CLOSE) && w - 4 >= from[n] && b[w - 2] === DOT && b[w - 3] === ZERO && b[w - 4] === MINUS) {
        b[w - 4] = ZERO;
        b[w - 3] = DOT;
        b[w - 2] = c;
        w--;
        if (c === COMMA) num = w;
      }
    }
    if (start >= end || str) return src;
    start++;
    if (b[from[n]] === OPEN) for (const [h, l] of HEADS) if (h[0] === OPEN && h.every((x, i) => b[from[n] + i] === x)) lvl = l;
    level[n] = Math.max(0, lvl);
    ids[n] = id;
    to[n] = w;
    maxId = Math.max(maxId, id);
    n++;
  }
  if (!n || maxId > 50 * n + 1000) return src;

  // 2. shodné záznamy: `same[k]` = první stejný
  const at = new Int32Array(maxId + 1).fill(-1);
  for (let k = 0; k < n; k++) {
    if (at[ids[k]] >= 0) return src;
    at[ids[k]] = k;
  }
  const same = new Int32Array(n);
  for (let k = 0; k < n; k++) same[k] = k;
  let size = 1024;
  let first = 0;
  for (let k = 0; k < n; k++) if (level[k] === 1) first++;
  while (size < 2 * first) size *= 2;
  const table = new Int32Array(size).fill(-1);
  for (let k = 0; k < n; k++) {
    if (level[k] !== 1) continue;
    let h = 0x811c9dc5;
    for (let i = from[k]; i < to[k]; i++) h = Math.imul(h ^ b[i], 0x01000193);
    h ^= h >>> 15;
    const len = to[k] - from[k];
    for (let s = h & (size - 1); ; s = (s + 1) & (size - 1)) {
      const o = table[s];
      if (o < 0) {
        table[s] = k;
        break;
      }
      if (to[o] - from[o] !== len) continue;
      let i = 0;
      while (i < len && b[from[o] + i] === b[from[k] + i]) i++;
      if (i === len) {
        same[k] = o;
        break;
      }
    }
  }
  let lost = false;
  const target = (id: number): number => {
    const k = id <= maxId ? at[id] : -1;
    if (k < 0) lost = true;
    return k < 0 ? 0 : same[k];
  };
  for (let l = 2; l <= 4; l++) {
    const seen = new Map<string, number>();
    for (let k = 0; k < n; k++) {
      if (level[k] !== l) continue;
      const key = text(b, from[k], to[k]).replace(/#(\d+)/g, (_m, d: string) => `#${target(+d)}`);
      const o = seen.get(key);
      if (o === undefined) seen.set(key, k);
      else same[k] = o;
    }
  }

  // 3. zápis s novými čísly
  const no = new Int32Array(n);
  let kept = 0;
  for (let k = 0; k < n; k++) if (same[k] === k) no[k] = ++kept;
  const out = new Uint8Array(src.length + 16);
  out.set(src.subarray(0, data + 5));
  let p = data + 5;
  out[p++] = NL;
  const put = (v: number) => {
    out[p++] = HASH;
    let q = 1;
    while (q * 10 <= v) q *= 10;
    for (; q >= 1; q = Math.floor(q / 10)) out[p++] = ZERO + (Math.floor(v / q) % 10);
  };
  for (let k = 0; k < n; k++) {
    if (same[k] !== k) continue;
    let line = p;
    put(no[k]);
    out[p++] = EQ;
    let str = false;
    for (let i = from[k]; i < to[k]; i++) {
      const c = b[i];
      if (c === QUOTE) str = !str;
      if (c === HASH && !str) {
        let v = 0;
        for (i++; digit(b[i]) && i < to[k]; i++) v = v * 10 + b[i] - ZERO;
        i--;
        put(no[target(v)]);
        continue;
      }
      out[p++] = c;
      if (c === COMMA && !str && p - line > LINE) {
        out[p++] = NL;
        line = p;
      }
    }
    out[p++] = SEMI;
    out[p++] = NL;
  }
  if (lost || p + src.length - end > out.length) return src;
  out.set(src.subarray(end), p);
  p += src.length - end;
  return p < src.length ? out.slice(0, p) : src;
}
