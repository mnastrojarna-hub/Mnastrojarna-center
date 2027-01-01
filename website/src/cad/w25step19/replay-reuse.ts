/**
 * Vlna 25 kolo 19 (stopa step, N19-21): proč export sestavoval model dvakrát (zpráva agenta: „dvě sekvence 1/22…22/22“).
 *
 * Příčina (reprodukováno, test w25step19/replay-reuse.test.ts): před exportem se deník zakázky přehraje v čisté relaci
 * (engine/provenance-replay.ts `proveDoc`, štítek NATIVNÍ) a otisk geometrie přehraného dílu se porovná s modelem. Přehrání
 * vytvoří tytéž prvky, ale s NOVÝMI náhodnými id; mezipaměť stavby (build.ts) porovnává prvky celým JSON včetně id, takže se
 * shoda nenašla a díl se postavil celý znovu od prvku 1 – u velkého dílu minuty navíc.
 *
 * Oprava: jádro přehrání (`alignedKernel`) dá v dokumentu přehraného dílu téhož názvu prvku, který se s prvkem modelu na
 * stejném místě stromu shoduje až na id (JSON prvku; odkazy na už spárované prvky se přejmenují také), id prvku modelu.
 * Mezipaměť stavby pak pozná tentýž strom a naváže na uložený stav – stavba je deterministická funkce vstupu, takže
 * geometrie je táž. Jakýkoli jiný rozdíl (parametr, pořadí, typ prvku) = od toho prvku stavba jako dřív. Přehrání skriptu
 * (chyby řádků, počet prvků, otisk geometrie, kóty listů) i porovnání s modelem proběhne vždy celé.
 */
import type { CadDoc, Feature } from "../types";

let alignOn = true;
/** jen pro testy (ablace N19-21): vypnout sladění id přehrání */
export function setReplayAlign(on: boolean): void {
  alignOn = on;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** nahradí v JSON hodnotě všechna id podle mapy (jako celé tokeny) */
function remapText(text: string, map: Map<string, string>): string {
  const order = [...map.keys()].sort((a, b) => b.length - a.length);
  for (const id of order) text = text.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRe(id)}(?![A-Za-z0-9_])`, "g"), map.get(id) as string);
  return text;
}

/**
 * Mapa id prvků přehraného dílu → id prvků modelu: prvek na stejném místě stromu, který se s prvkem modelu shoduje až na id
 * (a odkazy na už spárované prvky), dostane id modelu. Párování končí prvním odlišným prvkem – dál se nic nepřejmenuje.
 */
export function alignFeatureIds(replayed: readonly Feature[], model: readonly Feature[]): Map<string, string> {
  const map = new Map<string, string>();
  const n = Math.min(replayed.length, model.length);
  for (let i = 0; i < n; i++) {
    const f = replayed[i];
    const o = model[i];
    if (f.id === o.id) continue;
    if (f.type !== o.type) break;
    const trial = new Map(map).set(f.id, o.id);
    if (remapText(JSON.stringify(f), trial) !== JSON.stringify(o)) break;
    map.set(f.id, o.id);
  }
  return map;
}

const isDoc = (x: unknown): x is CadDoc => !!x && typeof x === "object" && Array.isArray((x as CadDoc).features) && typeof (x as CadDoc).name === "string";

/** id v hodnotě výsledku jádra zpět na id přehrání (řetězce a klíče objektů; typová pole a tvary se neprocházejí) */
function remapValue(v: unknown, inv: Map<string, string>, depth = 0): unknown {
  if (typeof v === "string") return inv.get(v) ?? v;
  if (!v || typeof v !== "object" || depth > 12 || ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
  if (Array.isArray(v)) {
    let changed = false;
    const out = v.map((x) => {
      const y = remapValue(x, inv, depth + 1);
      if (y !== x) changed = true;
      return y;
    });
    return changed ? out : v;
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return v;
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const k2 = inv.get(k) ?? k;
    const y = remapValue(x, inv, depth + 1);
    if (k2 !== k || y !== x) changed = true;
    out[k2] = y;
  }
  return changed ? out : v;
}

/**
 * Jádro pro přehrání: dokument přehraného dílu (týž název, díl) jde do jádra s id prvků sladěnými s modelem (`alignFeatureIds`)
 * – mezipaměť stavby pak pozná tentýž strom a naváže na uložený stav; ve výsledku se id vrátí na id přehrání (stav prvků,
 * vyřešené roviny), takže relace přehrání vidí své vlastní prvky. Ostatní volání beze změny.
 */
export function alignedKernel<K extends object>(kernel: K, model: CadDoc | readonly CadDoc[]): K {
  // LT28-20: deník zakázky s více díly – sladí se každý otevřený díl, jinak se při každém běhu stavěly všechny ostatní znovu
  const models = new Map<string, CadDoc>();
  for (const m of Array.isArray(model) ? (model as readonly CadDoc[]) : [model as CadDoc]) {
    const name = m.name.toLowerCase();
    if ((m.kind ?? "part") === "part" && m.features.length && !models.has(name)) models.set(name, m);
  }
  if (!alignOn || !models.size) return kernel;
  return new Proxy(kernel, {
    get(target, prop, recv) {
      const f = Reflect.get(target, prop, recv) as unknown;
      if (typeof f !== "function") return f;
      return (...args: unknown[]) => {
        const d = args[0];
        const model = isDoc(d) && (d.kind ?? "part") === "part" ? models.get(d.name.toLowerCase()) : undefined;
        if (!isDoc(d) || !model) return (f as (...a: unknown[]) => unknown).apply(target, args);
        const map = alignFeatureIds(d.features, model.features);
        if (!map.size) return (f as (...a: unknown[]) => unknown).apply(target, args);
        let aligned: CadDoc;
        try {
          aligned = JSON.parse(remapText(JSON.stringify(d), map)) as CadDoc;
        } catch {
          return (f as (...a: unknown[]) => unknown).apply(target, args);
        }
        const inv = new Map([...map].map(([a, b]) => [b, a]));
        const res = (f as (...a: unknown[]) => unknown).apply(target, [aligned, ...args.slice(1)]);
        return res instanceof Promise ? res.then((x) => remapValue(x, inv)) : remapValue(res, inv);
      };
    },
  });
}
