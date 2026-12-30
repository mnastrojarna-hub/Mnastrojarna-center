/**
 * Vlna 28 (VE28-08): soubor `.mcad` nese vedle postupu i hotový tvar dílů sestavy k zobrazení. Skříň, která se staví minutu, se po
 * otevření ukáže hned; dřív se při každém otevření stavěla znovu.
 *
 * Kdy tvar platí: klíč = otisk postupu dílu (`sourceKey`), takže změněný díl svůj starý tvar nenajde. Tvar z verze programu, která
 * tvary počítala jinak (`SHAPE_STAMP`), se ukáže taky hned, ale díl se na pozadí postaví znovu a výsledek ho nahradí (`current: false`). Přesné operace (měření, export,
 * kolize) berou přesné těleso uložené vedle tvaru (`bodies`, VE28-09, w28rychlost/exact-body.ts); když chybí nebo je z jiné verze,
 * postaví ho z postupu.
 */
import { bytesToB64, b64ToBytes } from "../blobs";
import { sourceKey } from "../assembly";
import type { BuildResult, CadDoc } from "../types";
import { SHAPE_STAMP } from "../w25gui18/app-version";
import { mateFacesOf, noteMateFaces } from "./mate-faces";
import { noteBug } from "../w28hlaseni/quiet";
import { packPart, unpackPart } from "../w26vykon/lite";
import { canDeflate } from "../w26vykon/lite-codec";

/** `parts`: otisk postupu → sbalený tvar (MNL2, base64); `bodies`: přesné těleso dílu, který se staví dlouho (VE28-09) */
export type FileShapes = { app: string; parts: Record<string, string>; bodies?: Record<string, string> };
const QUALITY = "light";
/** víc než tolik tvarů se do souboru nedává (dál už by soubor zdržoval víc než stavba) */
const MAX_BYTES = 24 * 1048576;
/** tolik nejvýš zaberou v souboru přesná tělesa */
const MAX_BODIES = 16 * 1048576;
/** z posledních otevřených souborů se v paměti drží nejvýš tolik */
const KEEP_BYTES = 64 * 1048576;

const packed = new WeakMap<BuildResult, { b: string | null; faces: number }>();
const known = new Map<string, { app: string; data: string; body?: string }>();
let bytes = 0;

/** Sbalí tvary dílů, které jsou postavené a bez chyby; `undefined` = není co uložit. */
export async function packShapes(keys: Iterable<string>, resultOf: (key: string) => BuildResult | null | undefined, version = SHAPE_STAMP): Promise<FileShapes | undefined> {
  if (!canDeflate) return undefined;
  const parts: Record<string, string> = {};
  const bodies: Record<string, string> = {};
  let [sum, exact] = [0, 0];
  for (const key of new Set(keys)) {
    const r = resultOf(key);
    if (!r?.mesh?.triangles.length || r.paramErrors?.length || r.status.some((s) => !s.ok)) continue;
    const mateFaces = mateFacesOf(key); // VE28-14: plochy vazeb, ať přepočet po otevření díl nestaví
    const faces = Object.keys(mateFaces ?? {}).length;
    const had = packed.get(r);
    let b = had?.faces === faces ? had.b : undefined;
    if (b === undefined) {
      try {
        b = bytesToB64(await packPart(mateFaces ? { ...r, mateFaces } : r, { part: key, quality: QUALITY, kernel: version }));
      } catch (bug0) {
        noteBug(bug0, "file-shapes.packShapes");
        b = null;
      }
      packed.set(r, { b, faces });
    }
    if (!b || sum + b.length > MAX_BYTES) continue;
    sum += b.length;
    parts[key] = b;
    if (!r.exact || exact + r.exact.length * 1.34 > MAX_BODIES) continue;
    bodies[key] = bytesToB64(r.exact);
    exact += bodies[key].length;
  }
  return sum ? { app: version, parts, ...(exact ? { bodies } : {}) } : undefined;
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

const sizeOf = (x?: { data: string; body?: string }) => (x ? x.data.length + (x.body?.length ?? 0) : 0);

/** Zapamatuje si tvary z otevřeného souboru (`raw` = celý JSON projektu). */
export function noteShapes(raw: unknown): void {
  const s = (raw as { shapes?: FileShapes } | null)?.shapes;
  if (!s || typeof s !== "object" || typeof s.app !== "string" || !s.parts || typeof s.parts !== "object") return;
  for (const [key, data] of Object.entries(s.parts)) {
    if (typeof data !== "string" || data.length > MAX_BYTES * 2) continue;
    const body = typeof s.bodies?.[key] === "string" ? s.bodies[key] : undefined;
    bytes += data.length + (body?.length ?? 0) - sizeOf(known.get(key));
    known.delete(key);
    known.set(key, { app: s.app, data, ...(body ? { body } : {}) });
  }
  for (const [key, x] of known) {
    if (bytes <= KEEP_BYTES) break;
    known.delete(key);
    bytes -= sizeOf(x);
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
    const current = x.app === version && u.head.kernel === version;
    if (current) noteMateFaces(key, u.result);
    return { result: current && x.body ? { ...u.result, exact: b64ToBytes(x.body) } : u.result, current };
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
