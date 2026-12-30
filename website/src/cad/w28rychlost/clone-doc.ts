/**
 * Kopie dokumentu pro běh příkazů: totéž co `JSON.parse(JSON.stringify(doc))`, jen díl vložený do sestavy víckrát zůstane i v kopii
 * jedním objektem (VE28-13). Dřív z jednoho dokumentu lopatky vzniklo při každém příkazu 1 400 samostatných a každý další otisk,
 * kusovník i uložení je procházely znovu. Díly v komponentách se proto nesmějí měnit na místě – mění se výměnou `source`.
 */
import type { CadDoc } from "../types";
import { carryAsm } from "./asm-memo";

export function cloneDoc(doc: CadDoc): CadDoc {
  const shared = new Map<object, unknown>();
  const walk = (x: unknown): unknown => {
    if (x === null || typeof x === "string" || typeof x === "boolean") return x;
    if (typeof x === "number") return Number.isFinite(x) ? x + 0 : null; // jako JSON (−0 → 0)
    if (typeof x !== "object") return undefined;
    if (Array.isArray(x)) return x.map((v) => walk(v) ?? null);
    const json = (x as { toJSON?: unknown }).toJSON;
    if (typeof json === "function") return walk(json.call(x));
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(x)) {
      const v = (x as Record<string, unknown>)[k];
      const y = k === "source" && isPart(v) ? source(v) : walk(v);
      if (y !== undefined) out[k] = y;
    }
    return out;
  };
  const source = (s: { kind: string; doc: object }): unknown => {
    let d = shared.get(s.doc);
    if (!d) shared.set(s.doc, (d = guard(walk(s.doc))));
    return { ...(walk({ ...s, doc: null }) as object), doc: d };
  };
  const copy = walk(doc) as CadDoc;
  carryAsm(doc, copy); // rozklad velké sestavy se kopií nemění (VE28-02)
  return copy;
}
/** v testech (vitest.setup) jsou díly komponent zmrazené – úprava na místě by změnila všechny výskyty, tak ať spadne hned tady */
const guard = <T,>(x: T): T => {
  if (!(globalThis as { __mcadFreezeParts?: boolean }).__mcadFreezeParts || !x || typeof x !== "object") return x;
  for (const v of Object.values(x)) guard(v);
  return Object.freeze(x);
};
const isPart = (s: unknown): s is { kind: string; doc: object } => {
  const x = s as { kind?: unknown; doc?: unknown } | null;
  return !!x && typeof x === "object" && (x.kind === "part" || x.kind === "asm") && !!x.doc && typeof x.doc === "object";
};
