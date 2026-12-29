/**
 * Vlna 28 (VE28-08): soubor `.mcad` nese vedle postupu i hotový tvar dílů sestavy k zobrazení. Skříň, která se staví minutu, se po
 * otevření ukáže hned; dřív se při každém otevření stavěla znovu.
 *
 * Kdy tvar platí: klíč = otisk postupu dílu (`sourceKey`), takže změněný díl svůj starý tvar nenajde. Tvar z verze programu, která
 * tvary počítala jinak (`SHAPE_STAMP`), se ukáže taky hned, ale díl se na pozadí postaví znovu a výsledek ho nahradí (`current: false`). Přesné operace (měření, export,
 * kolize) staví vždy z postupu.
 */
import { bytesToB64, b64ToBytes } from "../blobs";
import { sourceKey } from "../assembly";
import type { BuildResult, CadDoc } from "../types";
import { SHAPE_STAMP } from "../w25gui18/app-version";
import { noteBug } from "../w28hlaseni/quiet";
import { packPart, unpackPart } from "../w26vykon/lite";
import { canDeflate } from "../w26vykon/lite-codec";

/** `parts`: otisk postupu → sbalený tvar (MNL2, base64) */
export type FileShapes = { app: string; parts: Record<string, string> };
const QUALITY = "light";
/** víc než tolik tvarů se do souboru nedává (dál už by soubor zdržoval víc než stavba) */
const MAX_BYTES = 24 * 1048576;
/** z posledních otevřených souborů se v paměti drží nejvýš tolik */
const KEEP_BYTES = 64 * 1048576;

const packed = new WeakMap<BuildResult, string | null>();
const known = new Map<string, { app: string; data: string }>();
let bytes = 0;

/** Sbalí tvary dílů, které jsou postavené a bez chyby; `undefined` = není co uložit. */
export async function packShapes(keys: Iterable<string>, resultOf: (key: string) => BuildResult | null | undefined, version = SHAPE_STAMP): Promise<FileShapes | undefined> {
  if (!canDeflate) return undefined;
  const parts: Record<string, string> = {};
  let sum = 0;
  for (const key of new Set(keys)) {
    const r = resultOf(key);
    if (!r?.mesh?.triangles.length || r.paramErrors?.length || r.status.some((s) => !s.ok)) continue;
    let b = packed.get(r);
    if (b === undefined) {
      try {
        b = bytesToB64(await packPart(r, { part: key, quality: QUALITY, kernel: version }));
      } catch (bug0) {
        noteBug(bug0, "file-shapes.packShapes");
        b = null;
      }
      packed.set(r, b);
    }
    if (!b || sum + b.length > MAX_BYTES) continue;
    sum += b.length;
    parts[key] = b;
  }
  return sum ? { app: version, parts } : undefined;
}

/** samostatný díl nese hotový tvar, až když jeho stavba trvá aspoň tolik (ms) – u běžného dílu by soubor jen zvětšil */
const HEAVY_MS = 1500;
const partKey = (doc: CadDoc) => sourceKey({ kind: "part", doc });

/** Tvar těžkého dílu do jeho vlastního souboru; `r` = výsledek stavby právě tohoto postupu. */
export async function packOnePart(doc: CadDoc, r: BuildResult | null | undefined, minMs = HEAVY_MS): Promise<FileShapes | undefined> {
  if (!r || Math.max(r.ms, r.status.reduce((ms, s) => ms + (s.ms ?? 0), 0)) < minMs) return undefined;
  return packShapes([partKey(doc)], () => r);
}
/** Hotový obraz samostatně otevřeného dílu ze souboru – ukáže se hned, přesné těleso mezitím počítá jádro. */
export async function partShape(doc: CadDoc): Promise<BuildResult | null> {
  return known.size && doc.kind !== "assembly" && doc.kind !== "draft" ? ((await shapeOf(partKey(doc)))?.result ?? null) : null;
}

/** Zapamatuje si tvary z otevřeného souboru (`raw` = celý JSON projektu). */
export function noteShapes(raw: unknown): void {
  const s = (raw as { shapes?: FileShapes } | null)?.shapes;
  if (!s || typeof s !== "object" || typeof s.app !== "string" || !s.parts || typeof s.parts !== "object") return;
  for (const [key, data] of Object.entries(s.parts)) {
    if (typeof data !== "string" || data.length > MAX_BYTES * 2) continue;
    bytes += data.length - (known.get(key)?.data.length ?? 0);
    known.delete(key);
    known.set(key, { app: s.app, data });
  }
  for (const [key, x] of known) {
    if (bytes <= KEEP_BYTES) break;
    known.delete(key);
    bytes -= x.data.length;
  }
}

/** drží se tu nějaké tvary z otevřených souborů? */
export const hasShapes = (): boolean => known.size > 0;

/** Uložený tvar dílu; `current` = tahle verze programu by ho spočítala stejně (jinak se díl na pozadí postaví znovu). */
export async function shapeOf(key: string, version = SHAPE_STAMP): Promise<{ result: BuildResult; current: boolean } | null> {
  const x = known.get(key);
  if (!x || !canDeflate) return null;
  try {
    const u = await unpackPart(b64ToBytes(x.data));
    if (!u || u.level !== "full" || u.head.part !== key || !u.result.mesh || !Array.isArray(u.result.status)) return null;
    return { result: u.result, current: x.app === version && u.head.kernel === version };
  } catch (bug0) {
    noteBug(bug0, "file-shapes.shapeOf");
    return null; // poškozený tvar = díl se postaví
  }
}

/** jen testy */
export const forgetShapes = (): void => {
  known.clear();
  bytes = 0;
};
