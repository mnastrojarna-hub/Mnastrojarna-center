/**
 * Vlna 25 kolo 10 (a21g, nález cizího agenta T04 5): POMOCNÉ ODSAZENÍ SKICI ŘEZU není rozměr dílu.
 *
 * Agent kreslí profil drážky v rovině odsazené tak, aby řez začínal (a končil) ve vzduchu – „skica YZ odsazení 19 … vysunout
 * 22 odebrat“ u náboje s otvorem Ø40 a čelem do R40: rovina X 19 leží v otvoru, konec X 41 za obvodem. Čísla 19, 22 (a 41)
 * pak žádnou hranu dílu neurčují (drážka je od R20 do R40), ale předávací zpráva je vedla jako „doplněno agentem: 19“.
 *
 * Rozhoduje geometrie, ne odhad: začátek odebrání se posune o δ ven (odsazení − δ ve smyslu vysunutí, délka + δ) a jádro
 * změří objem tělesa. Když se objem nezmění, začátek řezu leží ve vzduchu a odsazení (i délka) je pomocné. Totéž konec
 * (délka + δ): pomocná je délka a souřadnice konce. Jen odebrání vysunutím ze skici v základní rovině s jednoduchou délkou
 * (bez souměrnosti, úkosu, zkroucení, mezí „k ploše“ apod.) a skicou, kterou nic jiného nepoužívá; nejvýš MAX prvků.
 */
import type { KernelClient } from "../kernel-client";
import type { CadDoc, Feature } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

type ExtrudeF = Extract<Feature, { type: "extrude" }>;
type SketchF = Extract<Feature, { type: "sketch" }>;

const DELTA = 0.25;
const MAX = 6;

/** jednoduché odebrání vysunutím ze skici v základní rovině (kandidát na pomocné odsazení / délku) */
function simpleCut(doc: CadDoc, f: Feature): { e: ExtrudeF; s: SketchF } | null {
  if (f.suppressed || f.type !== "extrude" || f.mode !== "cut") return null;
  if (f.symmetric || f.draftAngle || f.extent || f.extent2 || f.from || f.dir || f.thin || f.twist || (f.endScale !== undefined && f.endScale !== 1)) return null;
  if (!(f.distance > 0)) return null;
  const s = doc.features.find((g): g is SketchF => g.id === f.sketchId && g.type === "sketch");
  if (!s || s.planeDef || s.plane.kind !== "base") return null;
  // skicu nesmí používat jiný prvek (posun roviny by změnil i ten)
  const users = doc.features.filter((g) => g !== f && g !== s && JSON.stringify(g).includes(`"${s.id}"`));
  if (users.length) return null;
  return { e: f, s };
}

const q6 = (v: number) => Math.round(v * 1e6) / 1e6;

/**
 * Pomocná čísla odebrání ze skici, jejichž začátek / konec leží ve vzduchu (objem tělesa se posunem o δ ven nezmění).
 * `volume` = objem tělesa dokumentu (už změřený); chyba jádra = nic se nevyřazuje.
 */
export async function auxCutNumbers(kernel: Pick<KernelClient, "measure">, doc: CadDoc, volume: number): Promise<number[]> {
  const cuts = doc.features.map((f) => simpleCut(doc, f)).filter((x): x is NonNullable<ReturnType<typeof simpleCut>> => x !== null).slice(0, MAX);
  if (!cuts.length) return [];
  const tol = Math.max(1e-4, Math.abs(volume) * 1e-9);
  const vol = async (d: CadDoc): Promise<number | null> => {
    try {
      const r = await kernel.measure({ kind: "body", src: { kind: "part" }, label: "" }, { doc: d });
      return r && r.kind === "body" ? r.body.volume : null;
    } catch (bug0) {
      noteBug(bug0, "aux-offset.vol");
      return null;
    }
  };
  const variant = (c: { e: ExtrudeF; s: SketchF }, dOff: number, dLen: number): CadDoc => ({
    ...doc,
    features: doc.features.map((g) => {
      if (g === c.s && c.s.plane.kind === "base") return { ...c.s, plane: { ...c.s.plane, offset: c.s.plane.offset + dOff } };
      if (g === c.e) return { ...c.e, distance: c.e.distance + dLen };
      return g;
    }),
  });
  const out: number[] = [];
  for (const c of cuts) {
    if (c.s.plane.kind !== "base") continue;
    const o = c.s.plane.offset;
    const sgn = c.e.reverse ? -1 : 1;
    const startAir = o !== 0 ? await vol(variant(c, -sgn * DELTA, DELTA)) : null;
    const endAir = await vol(variant(c, 0, DELTA));
    const sAux = startAir !== null && Math.abs(startAir - volume) <= tol;
    const eAux = endAir !== null && Math.abs(endAir - volume) <= tol;
    if (sAux) out.push(q6(Math.abs(o)));
    if (sAux || eAux) out.push(q6(c.e.distance));
    if (eAux) out.push(q6(Math.abs(o + sgn * c.e.distance)));
  }
  return [...new Set(out)];
}
