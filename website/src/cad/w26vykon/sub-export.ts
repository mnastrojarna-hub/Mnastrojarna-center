/**
 * Export jedné komponenty sestavy (podsestava, díl, díl ze souboru) do samostatného souboru (vlna 26, B5):
 * `export step podsestava "Název"` i místní nabídka komponenty. Sestava, její záznamy exportů ani přesná tělesa ostatních dílů
 * se nemění a nepřipravují – z obří sestavy tak jde vydat jen potřebná část.
 */
import { componentPaint } from "../asm-color";
import { uid, type AsmComponent, type CadDoc } from "../types";

/** komponenta jako samostatný dokument v její vlastní soustavě souřadnic */
export function componentDoc(c: AsmComponent): CadDoc {
  const s = c.source;
  if (s.kind === "file") return { app: "mnastrojarna-cad", version: 2, name: c.name, material: c.material ?? "ocel", kind: "part", color: c.color, ...(c.faceColors ? { faceColors: c.faceColors } : {}), features: [{ id: uid(), name: `Import ${s.fileName}`, type: "import", fileName: s.fileName, format: s.format, data: s.data }] };
  if (s.kind === "asm") return { ...structuredClone(s.doc), kind: "assembly" };
  const paint = componentPaint(c); // barva výskytu platí i v samostatném souboru
  return { ...structuredClone(s.doc), kind: "part", color: paint.color, faceColors: paint.faces };
}
