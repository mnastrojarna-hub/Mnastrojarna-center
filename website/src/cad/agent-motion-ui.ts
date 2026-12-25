/**
 * Vlna 24, kolo 4 (stopa b – mapa rozhraní AS-458, AS-470 až AS-472, AS-498, AS-526): ovládání panelu pohybové studie textem.
 *
 *   pohyb panel ukotvit | plovoucí | sbalit | rozbalit | zavřít     ukotvení vpravo / plovoucí, lišta přehrávání, zavřít studii
 *   pohyb zavřít                                                    totéž jako křížek panelu (lišta i panel)
 *   pohyb graf [poloha | rychlost | zrychlení | síla | vůle]         hodnoty veličiny v protokolu + graf v panelu (bez veličiny výpis)
 *   pohyb export zrušit                                             zrušit běžící export snímků / videa (tlačítko Zrušit lišty)
 *   pohyb přejít kolize [N] | minimum                               mezipoloha N-té kolize mezi kroky / minima vůle (tlačítka panelu)
 *
 * Čistý rozbor (Node); provedení: cad/asm-agent-kin.ts (text, výpočet) → pokyn panelu (MotionSignal) → motion-panel.tsx.
 * Bez aplikace (CLI) se vypíše text a okno dá ℹ ui.no-view – nikdy tiché ✓.
 */
import { tr } from "./i18n";
import { asmWords as W, asmIsNum, type AsmCursor } from "./agent-asm";

export type MotionPanelAct = "dock" | "float" | "collapse" | "expand" | "close";
export type MotionGraphKey = "pos" | "vel" | "acc" | "force" | "clearance";
export type MotionUiCmd =
  | { op: "panel"; act: MotionPanelAct }
  | { op: "graph"; key: MotionGraphKey | null }
  | { op: "diagram"; channels: string[]; unwrap: boolean; list: boolean }
  | { op: "exportCancel" }
  | { op: "goto"; what: "clash" | "min"; n: number };

const K = {
  panel: W("panel", "okno", "fenster", "window"),
  close: W("zavřít", "zavrit", "close", "schließen", "schliessen"),
  graph: W("graf", "grafu", "průběh", "graph", "chart", "plot", "diagramm", "grafik", "kurve", "verlauf"),
  diagram: W("diagram", "diagramy", "kanaldiagramm"),
  channels: W("kanály", "kanaly", "kanál", "kanal", "channels", "channel", "kanäle", "kanaele"),
  unwrap: W("rozbalit", "unwrap", "abwickeln"),
  export: W("export", "exportovat", "exportieren"),
  cancel: W("zrušit", "zrusit", "přerušit", "prerusit", "cancel", "abort", "abbrechen"),
  goto: W("přejít", "prejit", "skočit", "skocit", "goto", "jump", "springen", "springe", "gehe"),
  to: W("na", "to", "zu", "auf"),
  clash: W("kolize", "kolizi", "kolizí", "collision", "collisions", "clash", "interference", "kollision", "kollisionen"),
  min: W("minimum", "min", "minima", "nejmenší"),
};
const ACTS: [Set<string>, MotionPanelAct][] = [
  [W("ukotvit", "vpravo", "dock", "right", "andocken", "rechts"), "dock"],
  [W("plovoucí", "plovouci", "uvolnit", "float", "floating", "undock", "schwebend", "lösen", "loesen", "frei"), "float"],
  [W("sbalit", "lišta", "lista", "kompaktní", "kompaktni", "collapse", "compact", "bar", "einklappen", "kompakt", "leiste"), "collapse"],
  [W("rozbalit", "celý", "cely", "plný", "plny", "expand", "full", "ausklappen", "voll"), "expand"],
  [W("zavřít", "zavrit", "close", "schließen", "schliessen"), "close"],
];
const GRAPHS: [Set<string>, MotionGraphKey][] = [
  [W("poloha", "polohy", "těžiště", "teziste", "position", "pos", "lage", "schwerpunkt"), "pos"],
  [W("rychlost", "rychlosti", "velocity", "speed", "geschwindigkeit"), "vel"],
  [W("zrychlení", "zrychleni", "acceleration", "accel", "beschleunigung"), "acc"],
  [W("síla", "sila", "síly", "sily", "pružiny", "pruziny", "pružina", "force", "forces", "spring", "springs", "kraft", "kräfte", "federkraft", "federn"), "force"],
  [W("vůle", "vule", "clearance", "gap", "spiel", "abstand"), "clearance"],
];
export const MOTION_UI_USE = () =>
  tr("pohyb panel ukotvit|plovoucí|sbalit|rozbalit|zavřít · pohyb graf [poloha|rychlost|zrychlení|síla|vůle] · pohyb diagram kanály [\"A Z\" …] [rozbalit] · pohyb export zrušit · pohyb přejít kolize [N] | minimum");

/** rozbor za slovem `pohyb`; null = jiný podpříkaz studie */
export function parseMotionUiText(c: AsmCursor): MotionUiCmd | null {
  const end = (cmd: MotionUiCmd, what: string): MotionUiCmd => {
    if (!c.done) throw new Error(tr("pohyb {0}: bez dalších voleb („{1}“) – {2}", what, c.peek()!.t, MOTION_UI_USE()));
    return cmd;
  };
  if (c.is(K.panel)) {
    const w = c.peek(1)?.t ?? "";
    c.i++;
    const act = ACTS.find(([s]) => c.is(s))?.[1];
    if (!act) throw new Error(tr("pohyb panel {0}: ukotvit | plovoucí | sbalit | rozbalit | zavřít", w));
    c.i++;
    return end({ op: "panel", act }, tr("panel"));
  }
  if (c.is(K.close)) {
    c.i++;
    return end({ op: "panel", act: "close" }, tr("zavřít"));
  }
  if (c.is(K.graph)) {
    c.i++;
    if (c.done) return { op: "graph", key: null };
    const key = GRAPHS.find(([s]) => c.is(s))?.[1];
    if (!key) throw new Error(tr("pohyb graf {0}: neznámá veličina – poloha | rychlost | zrychlení | síla | vůle (bez veličiny výpis grafů studie)", c.peek()!.t));
    c.i++;
    return end({ op: "graph", key }, tr("graf"));
  }
  // vlna 26 N22-11: `pohyb diagram [kanály] ["A Z" "B RX" …] [rozbalit]`; `pohyb diagram kanály` = výpis
  if (c.is(K.diagram)) {
    c.i++;
    const kw = c.is(K.channels);
    if (kw) c.i++;
    const channels: string[] = [];
    let unwrap = false;
    while (!c.done) {
      if (c.peek()!.t === ",") c.i++;
      else if (!c.peek()!.q && c.is(K.unwrap)) (unwrap = true), c.i++;
      else if (c.peek()!.q) channels.push(c.peek()!.t), c.i++;
      else throw new Error(tr("pohyb diagram: název kanálu patří do uvozovek („{0}“) – pohyb diagram kanály \"A Z\" \"B RX\" [rozbalit]; výpis: pohyb diagram kanály", c.peek()!.t));
    }
    return { op: "diagram", channels, unwrap, list: kw && !channels.length };
  }
  // `pohyb export zrušit` – před `pohyb export <formát>` (cad/agent-motion.ts)
  if (c.is(K.export) && c.is(K.cancel, 1)) {
    c.i += 2;
    return end({ op: "exportCancel" }, tr("export zrušit"));
  }
  // `pohyb přejít kolize [N] | minimum`, `pohyb na kolizi [N]`, `pohyb na minimum`
  const go = c.is(K.goto) ? 1 : c.is(K.to) && (c.is(K.clash, 1) || c.is(K.min, 1)) ? 1 : 0;
  if (go) {
    c.i += go;
    if (c.is(K.to)) c.i++;
    if (c.is(K.clash)) {
      c.i++;
      let n = 1;
      if (!c.done && asmIsNum(c.peek()!.t)) {
        n = c.num(tr("kolize"));
        if (!Number.isInteger(n) || n < 1) throw new Error(tr("pohyb přejít kolize N: pořadí kolize 1, 2, … (výpis kolizí: pohyb stav)"));
      }
      return end({ op: "goto", what: "clash", n }, tr("přejít kolize"));
    }
    if (c.is(K.min)) {
      c.i++;
      return end({ op: "goto", what: "min", n: 1 }, tr("přejít minimum"));
    }
    throw new Error(tr("pohyb přejít: kolize [N] | minimum – mezipoloha kolize mezi kroky nebo minima vůle"));
  }
  return null;
}
