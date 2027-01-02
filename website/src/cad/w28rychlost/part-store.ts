/**
 * Hotové díly rozestavěné sestavy ve výstupní složce CLI (`.mcad-dily/`, hlášení 3470b995). Sestava se 141 různými díly se do limitu
 * 120 s nevešla a pokračování relace je stavělo celé znovu, takže nikdy nedoběhla. Každý pomalejší díl se proto uloží hned po
 * postavení a další běh ve stejné složce postaví jen zbytek.
 *
 * Název souboru = otisk celého postupu dílu, verze programu a jazyka (upozornění prvků jsou přeložená), změněný díl svůj starý tvar
 * nenajde. Obsah hlídá otisk: poškozený nebo upravený soubor se nepoužije. Složku lze kdykoli smazat.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BLOB_PREFIX } from "../blobs";
import { getLang } from "../i18n";
import type { BuildResult, ComponentSource } from "../types";
import { SHAPE_STAMP } from "../w25gui18/app-version";
import { packPart, unpackPart } from "../w26vykon/lite";
import { noteBug } from "../w28hlaseni/quiet";

export const PART_DIR = ".mcad-dily";
/** díl postavený rychleji se neukládá (ms) */
export const STORE_MS = 100;
const MAX_BYTES = 256 * 1048576;
const QUALITY = "light";

export type StoredPart = { key: string; source: ComponentSource };
export type PartStore = {
  get(part: StoredPart): Promise<BuildResult | null>;
  put(part: StoredPart, r: BuildResult, ms: number): Promise<void>;
};

const sha = (b: string | Uint8Array) => createHash("sha256").update(b).digest();

export function partStoreIn(dir: string, version: string): PartStore {
  const home = path.join(dir, PART_DIR);
  const stamp = () => `${version}|${SHAPE_STAMP}|${getLang()}`;
  const nameOf = (s: ComponentSource): string | null => {
    if (s.kind !== "part") return null;
    const text = JSON.stringify(s.doc);
    return text.includes(BLOB_PREFIX) ? null : sha(`${stamp()}|${text}`).toString("hex"); // data importu drží jen krátký otisk
  };
  let used: number | null = null;
  const sizeNow = (): number => {
    if (!fs.existsSync(home)) return 0;
    return fs.readdirSync(home).reduce((s, f) => s + fs.statSync(path.join(home, f)).size, 0);
  };
  return {
    async get({ source }) {
      const id = nameOf(source);
      const file = id && path.join(home, id);
      if (!file || !fs.existsSync(file)) return null;
      try {
        const b = fs.readFileSync(file);
        const body = b.subarray(32);
        if (!sha(Buffer.concat([Buffer.from(id), body])).equals(b.subarray(0, 32))) return null;
        const n = body.readUInt32LE(0);
        const u = await unpackPart(new Uint8Array(body.subarray(4, 4 + n)));
        if (!u || u.level !== "full" || u.head.part !== id) return null;
        return body.length > 4 + n ? { ...u.result, exact: new Uint8Array(body.subarray(4 + n)) } : u.result;
      } catch (bug0) {
        noteBug(bug0, "part-store.get");
        return null; // díl se postaví
      }
    },
    async put({ source }, r, ms) {
      if (ms < STORE_MS || !r.mesh?.triangles.length || r.paramErrors?.length || r.status.some((s) => !s.ok)) return;
      const id = nameOf(source);
      if (!id) return;
      try {
        const pack = await packPart(r, { part: id, quality: QUALITY, kernel: version });
        const len = Buffer.alloc(4);
        len.writeUInt32LE(pack.length);
        const body = Buffer.concat([len, pack, r.exact ?? new Uint8Array()]);
        used ??= sizeNow();
        if (used + body.length > MAX_BYTES) return;
        used += body.length + 32;
        fs.mkdirSync(home, { recursive: true });
        // přes dočasný soubor – ukončený běh nenechá půlku
        const file = path.join(home, id);
        fs.writeFileSync(`${file}.tmp`, Buffer.concat([sha(Buffer.concat([Buffer.from(id), body])), body]));
        fs.renameSync(`${file}.tmp`, file);
      } catch (bug0) {
        noteBug(bug0, "part-store.put"); // jen urychlení příštího běhu
      }
    },
  };
}

/** pokračování relace v jiné výstupní složce převezme hotové díly ze složky relace */
export function adoptParts(from: string, to: string): void {
  try {
    const [a, b] = [path.join(from, PART_DIR), path.join(to, PART_DIR)];
    if (path.resolve(a) !== path.resolve(b) && fs.existsSync(a) && !fs.existsSync(b)) fs.cpSync(a, b, { recursive: true });
  } catch (bug0) {
    noteBug(bug0, "part-store.adopt");
  }
}
