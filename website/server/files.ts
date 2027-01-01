/**
 * Přenos složky úlohy mezi pamětí a šifrovaným úložištěm. Složku mohl plnit napadený výpočet, proto se nikdy nejde po odkazu:
 * soubor se otevře bez následování odkazu a znovu se ověří, že leží uvnitř složky úlohy.
 */
import fs from "node:fs";
import path from "node:path";
import type { SealWriter } from "./crypt";

const PART = 1048576;
export type Found = { rel: string; bytes: number; mtime: number };

/** běžné soubory ve složce (bez odkazů), seřazené */
export function listFiles(dir: string, depth = 12): Found[] {
  const out: Found[] = [];
  const walk = (d: string, rel: string, n: number) => {
    let names: fs.Dirent[];
    try {
      names = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of names) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory() && n > 0) walk(path.join(d, e.name), r, n - 1);
      else if (e.isFile()) {
        const st = fs.lstatSync(path.join(d, e.name), { throwIfNoEntry: false });
        if (st?.isFile()) out.push({ rel: r, bytes: st.size, mtime: st.mtimeMs });
      }
    }
  };
  walk(dir, "", depth);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** otevře soubor uvnitř `root`; odkaz ani cesta ven neprojde */
export function openInside(root: string, rel: string): number {
  const fd = fs.openSync(path.join(root, rel), fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  const real = process.platform === "linux" ? fs.readlinkSync(`/proc/self/fd/${fd}`) : fs.realpathSync(path.join(root, rel));
  if (!fs.fstatSync(fd).isFile() || !real.startsWith(fs.realpathSync(root) + path.sep)) {
    fs.closeSync(fd);
    throw new Error("soubor mimo složku úlohy");
  }
  return fd;
}
export function* readInside(root: string, rel: string): Generator<Buffer> {
  const fd = openInside(root, rel);
  try {
    const b = Buffer.allocUnsafe(PART);
    for (;;) {
      const n = fs.readSync(fd, b, 0, PART, null);
      if (!n) return;
      yield Buffer.from(b.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
}

const breathe = () => new Promise<void>((r) => setImmediate(r));
const len = (n: number) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};

/** celá složka do jednoho šifrovaného proudu: délka hlavičky, hlavička JSON, obsah */
export async function pack(root: string, list: readonly Found[], w: SealWriter): Promise<void> {
  for (const f of list) {
    const fd = openInside(root, f.rel);
    try {
      const size = fs.fstatSync(fd).size;
      const head = Buffer.from(JSON.stringify({ rel: f.rel, bytes: size }));
      w.write(Buffer.concat([len(head.length), head]));
      const b = Buffer.allocUnsafe(PART);
      for (let left = size; left > 0; ) {
        const n = fs.readSync(fd, b, 0, Math.min(PART, left), null);
        if (!n) throw new Error("soubor se při ukládání zkrátil");
        w.write(b.subarray(0, n));
        left -= n;
        await breathe();
      }
    } finally {
      fs.closeSync(fd);
    }
  }
}

export async function unpack(parts: Iterable<Buffer>, root: string): Promise<void> {
  const it = parts[Symbol.iterator]();
  let buf = Buffer.alloc(0);
  const need = (n: number): boolean => {
    while (buf.length < n) {
      const x = it.next();
      if (x.done) return false;
      buf = Buffer.concat([buf, x.value]);
    }
    return true;
  };
  while (need(8)) {
    const hl = Number(buf.readBigUInt64LE());
    if (!need(8 + hl)) throw new Error("neúplná záloha úlohy");
    const h = JSON.parse(buf.subarray(8, 8 + hl).toString()) as { rel: string; bytes: number };
    buf = buf.subarray(8 + hl);
    const file = path.join(root, h.rel);
    if (!file.startsWith(root + path.sep)) throw new Error("cesta mimo složku úlohy");
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const fd = fs.openSync(file, "w", 0o600);
    try {
      for (let left = h.bytes; left > 0; ) {
        if (!buf.length && !need(1)) throw new Error("neúplná záloha úlohy");
        const n = Math.min(left, buf.length);
        fs.writeSync(fd, buf, 0, n);
        buf = buf.subarray(n);
        left -= n;
      }
    } finally {
      fs.closeSync(fd);
    }
    await breathe();
  }
}
