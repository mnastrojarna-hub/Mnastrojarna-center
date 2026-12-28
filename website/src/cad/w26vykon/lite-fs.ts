/**
 * Mezipaměť teselací pro CLI (vlna 26, A1): složka zadaná `--cache <složka>` nebo proměnnou MNCAD_CACHE. Bez zadání se nic
 * neukládá. Jeden díl = jeden soubor pojmenovaný otiskem, obsah šifrovaný (lite-cache.ts); složku lze kdykoli smazat.
 */
import { fstatSync, mkdirSync, openSync, readSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { KernelClient } from "../kernel-client";
import type { ByteSource } from "./byte-source";
import { makeLiteCache, type LiteBackend, type LiteCache } from "./lite-cache";
import { noteBug, quiet } from "../w28hlaseni/quiet";

/** velký soubor na disku čtený po blocích (A5); popisovač se zavře s koncem běhu */
export function fsSource(file: string): ByteSource {
  const fd = openSync(file, "r");
  const size = fstatSync(fd).size;
  return {
    size,
    read(s, e) {
      const b = new Uint8Array(Math.max(0, Math.min(e, size) - s));
      for (let o = 0; o < b.length; ) {
        const n = readSync(fd, b, o, b.length - o, s + o);
        if (!n) throw new Error("EOF");
        o += n;
      }
      return b;
    },
  };
}

const EXT = ".mnl";
const NAME = /^[0-9a-f]{64}\.mnl$/;

export function fsLiteBackend(dir: string, maxBytes = 4 * 1024 * 1048576): LiteBackend {
  mkdirSync(dir, { recursive: true });
  const file = (id: string) => path.join(dir, id + EXT);
  const list = () =>
    readdirSync(dir)
      .filter((f) => NAME.test(f)) // cizí soubory ve složce se nikdy nesmažou
      .map((f) => ({ f: path.join(dir, f), s: statSync(path.join(dir, f)) }));
  return {
    async getMany(ids) {
      return ids.map((id) => {
        try {
          const b = readFileSync(file(id));
          const now = new Date();
          try {
            utimesSync(file(id), now, now); // poslední použití pro úklid
          } catch (bug0) {
            noteBug(bug0, "lite-fs.getMany.2");
            /* složka jen ke čtení */
          }
          return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
        } catch (bug0) {
          noteBug(bug0, "lite-fs.getMany");
          return undefined;
        }
      });
    },
    async putMany(l) {
      for (const x of l) {
        // zápis přes dočasný soubor – souběžný běh nikdy nepřečte půlku
        const tmp = `${file(x.id)}.${process.pid}.tmp`;
        writeFileSync(tmp, x.data, { mode: 0o600 });
        renameSync(tmp, file(x.id));
      }
      const all = list();
      let sum = all.reduce((s, x) => s + x.s.size, 0);
      if (sum <= maxBytes) return;
      for (const x of all.sort((a, b) => a.s.mtimeMs - b.s.mtimeMs)) {
        if (sum <= maxBytes * 0.8) break;
        rmSync(x.f, { force: true });
        sum -= x.s.size;
      }
    },
    async clear() {
      for (const x of list()) rmSync(x.f, { force: true });
    },
    async size() {
      const all = list();
      return { count: all.length, bytes: all.reduce((s, x) => s + x.s.size, 0) };
    },
  };
}

/**
 * Jádro s mezipamětí: díly, které v ní jsou, se nestaví (jádro dostane jen jejich zdroj a těleso postaví, až ho operace
 * potřebuje – odlehčený režim A2); ostatní postaví jádro a uloží se.
 */
export function withLiteCache<K extends Pick<KernelClient, "asmParts" | "asmKnow">>(kernel: K, lite: LiteCache): K {
  const build = kernel.asmParts;
  return {
    ...kernel,
    asmParts: async (parts, offset, total, lod) => {
      // jediný díl = přestavba kvůli přesné operaci (asm-env.ts), ne otevření – těleso musí vzniknout v jádře
      if (parts.length < 2) return build(parts, offset, total, lod);
      const got = new Map<string, Awaited<ReturnType<typeof build>>[number]>();
      const hits = await lite.get(parts, (l) => l.forEach((r) => got.set(r.key, r))).catch(() => new Set<string>());
      const rest = parts.filter((p) => !hits.has(p.key));
      if (hits.size) await kernel.asmKnow(parts.filter((p) => hits.has(p.key)));
      if (rest.length) {
        for (const r of await build(rest, (offset ?? 0) + hits.size, total ?? parts.length, lod)) got.set(r.key, r);
        await lite.put(rest, (k) => got.get(k)?.result).catch((bug0) => quiet(bug0, "lite-fs.asmParts", 0));
      }
      return parts.map((p) => got.get(p.key)).filter((r): r is NonNullable<typeof r> => !!r);
    },
  };
}
export const fsLiteCache = (dir: string, version: string): LiteCache => makeLiteCache(fsLiteBackend(dir), version);
