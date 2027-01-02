/**
 * Obsah omezeného odkazu (SO28-04): jen to, co je k prohlížení potřeba. Z dílu zůstane výsledný tvar (přesné těleso z jádra
 * jako jediný prvek), ze sestavy komponenty na svých místech, z výkresů obraz listu (SVG). Skládá se NOVÝ dokument z polí
 * vyjmenovaných níže – skici, prvky, proměnné, stavy, vazby, zakázka s deníkem, předloha, záznamy výstupů ani pole přidané
 * do dokumentu kdykoli později se do odkazu nedostanou samy od sebe.
 */
import { dataBytes, ensureDocBlobs, putBlob } from "../blobs";
import { sourceKey } from "../assembly";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc, Feature } from "../types";
import type { SheetImage } from "./rights";

export type FreezeEnv = {
  /** přesné těleso dílu (kernel `exportFile(doc, "brep")`) */
  body: (doc: CadDoc) => Promise<ArrayBuffer | Uint8Array>;
  /** listy dokumentu jako obraz; bez nich odkaz výkres nenese */
  sheets?: (doc: CadDoc) => Promise<SheetImage[]>;
};
export type Frozen = { doc: CadDoc; sheets?: SheetImage[] };

/** prvky, které samy těleso nevytvoří */
const AUX = new Set<Feature["type"]>(["sketch", "datum"]);
const shown = (d: Pick<CadDoc, "color" | "faceColors" | "density" | "massEach">) => ({
  ...(d.color ? { color: d.color } : {}),
  ...(d.faceColors ? { faceColors: d.faceColors } : {}),
  ...(d.density ? { density: d.density } : {}),
  ...(d.massEach ? { massEach: d.massEach } : {}),
});

async function frozenPart(d: CadDoc, env: FreezeEnv): Promise<CadDoc> {
  const head: CadDoc = { app: "mnastrojarna-cad", version: d.version, name: d.name, material: d.material, features: [], ...shown(d) };
  const live = d.features.filter((f) => !f.suppressed && !AUX.has(f.type));
  if (!live.length) return head;
  const only = live.length === 1 ? live[0] : null;
  const name = tr("Výsledný tvar");
  if (only?.type === "import") {
    // načtený soubor historii nemá: jde tak, jak je (i síť, ze které přesné těleso nevznikne), jen bez původního názvu souboru
    const { format, data, ref } = only;
    return { ...head, features: [{ id: "shape", name, type: "import", fileName: `${d.name}.${format}`, format, data: data.startsWith("mnblob:") ? data : putBlob(dataBytes(data)), ...(ref ? { ref } : {}) }] };
  }
  let body: Uint8Array;
  try {
    body = new Uint8Array(await env.body(d));
  } catch (e) {
    throw new Error(tr("odkaz jen k prohlížení: díl „{0}“ nemá hotový tvar – {1}", d.name, e instanceof Error ? e.message : String(e)));
  }
  return { ...head, features: [{ id: "shape", name, type: "import", fileName: `${d.name}.brep`, format: "brep", data: putBlob(body) }] };
}

async function frozenDoc(d: CadDoc, env: FreezeEnv, done: Map<string, Promise<CadDoc>>): Promise<CadDoc> {
  if (d.kind === "draft") return { app: "mnastrojarna-cad", version: d.version, name: d.name, material: d.material, kind: "draft", features: [], ...(d.draft ? { draft: d.draft } : {}) };
  if (d.kind !== "assembly") return frozenPart(d, env);
  const components: AsmComponent[] = [];
  for (const c of d.components ?? []) {
    let source = c.source;
    if (source.kind === "file") source = { kind: "file", fileName: `${c.name}.${source.format}`, format: source.format, data: source.data };
    else {
      const { kind, doc } = source;
      const key = `${doc.name}|${sourceKey(source)}|${JSON.stringify(shown(doc))}`; // otisk tvaru barvy nezná
      let p = done.get(key);
      if (!p) done.set(key, (p = frozenDoc(doc, env, done)));
      source = { kind, doc: await p };
    }
    components.push({
      id: c.id,
      name: c.name,
      source,
      placement: c.placement,
      ...shown(c),
      ...(c.material ? { material: c.material } : {}),
      ...(c.hidden ? { hidden: true } : {}),
      ...(c.fixed ? { fixed: true } : {}),
      ...(c.section ? { section: c.section } : {}),
      ...(c.alias ? { alias: c.alias } : {}),
    });
  }
  return { app: "mnastrojarna-cad", version: d.version, name: d.name, material: d.material, kind: "assembly", features: [], components };
}

/** dokument bez postupu tvorby a listy jako obraz */
export async function freezeDoc(d: CadDoc, env: FreezeEnv): Promise<Frozen> {
  await ensureDocBlobs(d);
  const doc = await frozenDoc(d, env, new Map());
  const sheets = d.drawings?.length && d.kind !== "draft" && env.sheets ? await env.sheets(d) : [];
  return { doc, ...(sheets.length ? { sheets } : {}) };
}
