/**
 * Odlehčené zobrazení velké sestavy (vlna 27, VS27-03 a 04): v pohybu jen velké díly, skryté normálie, práce jen s vybranou
 * podsestavou. Mění se jen to, co je vidět v 3D okně – sestava, kusovník, export i výkres zůstávají celé.
 *
 * „V pohybu jen velké díly“ a „už se neptat“ si prohlížeč pamatuje, skrytí platí pro otevřenou sestavu.
 */
import { groupKey } from "../asm-groups";
import { isFastener } from "../w26vykres/uncut";
import type { Leaf } from "../asm-flatten";
import { noteBug } from "../w28hlaseni/quiet";

export type LightView = { motion: boolean; ask: boolean; /** sestava, které patří skrytí */ doc: string; std: boolean; /** ponechaná komponenta nejvyšší úrovně */ focus: string | null };
const KEY = "mn-cad-light-view-v1";
const OFF: LightView = { motion: false, ask: true, doc: "", std: false, focus: null };

let st: LightView | null = null;
const subs = new Set<() => void>();
export function lightView(): LightView {
  if (st) return st;
  st = OFF;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<LightView>;
    st = { ...OFF, motion: s.motion === true, ask: s.ask !== false };
  } catch (bug0) {
    noteBug(bug0, "light-view.lightView");
    /* bez úložiště platí výchozí */
  }
  return st;
}
/** výchozí stav při vykreslení na serveru */
export const lightViewOff = () => OFF;
export function setLightView(p: Partial<LightView>): void {
  st = { ...lightView(), ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify({ motion: st.motion, ask: st.ask }));
  } catch (bug0) {
    noteBug(bug0, "light-view.setLightView");
    /* platí aspoň do zavření */
  }
  for (const f of subs) f();
}
export const onLightView = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** normálie: podle skupiny; díl ze STEP skupinu nemá, tam rozhodne název (šroub, matice, podložka, kolík…) */
export const isStdLeaf = (l: Pick<Leaf, "comp" | "path">): boolean => {
  const name = (l.comp.name ?? "").replace(/_+/g, " ");
  return groupKey(l.comp.group) === "Normálie" || isFastener(name) || PLAIN.test(name);
};
/** názvy ze STEP bývají bez diakritiky (Sroub_M8) */
const PLAIN = /(^|[^a-z])(sroub|podlozk|kolik|cep|nyt|zavlack|kulick)/i;

/** listy, jak je ukazuje 3D okno; beze změny vrací totéž pole */
export function lightLeaves(leaves: Leaf[], v: Pick<LightView, "doc" | "std" | "focus">, doc: string): Leaf[] {
  if (v.doc !== doc) return leaves;
  const focus = v.focus !== null && leaves.some((l) => l.topId === v.focus) ? v.focus : null;
  if (!v.std && focus === null) return leaves;
  const names = new Map<string, boolean>();
  const std = (l: Leaf) => {
    const k = `${l.comp.group ?? ""}|${l.comp.name}`;
    let r = names.get(k);
    if (r === undefined) names.set(k, (r = isStdLeaf(l)));
    return r;
  };
  return leaves.map((l) => (!l.hidden && ((v.std && std(l)) || (focus !== null && l.topId !== focus)) ? { ...l, hidden: true } : l));
}
