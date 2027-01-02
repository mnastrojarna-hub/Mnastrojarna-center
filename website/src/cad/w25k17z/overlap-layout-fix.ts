/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 2 – ověření kola 15 kap. 6): rada k ⚠ `drawing.overlap` smí jmenovat jen příkaz, který
 * MCAD sám zkusmo spočítal a který překryvy na listu skutečně sníží.
 *
 * Nález: obecná rada „menší měřítko nebo větší formát … (výkres měřítko 1:2)“ provedená doslova zhoršila list ze 3 na
 * 6 překryvů (pohledy se zmenšily, kóty se stlačily k sobě). Obecné příklady formátu / měřítka jsou proto z rad pryč
 * (drawing-overlaps.ts, w25mcpx/overlap-tip.ts, code-advice.ts) a místo nich MCAD:
 *  1. zkusí nejbližší větší formáty listu a nejbližší menší normalizovaná měřítka – TÝMŽ příkazem, jaký by agent napsal
 *     (`výkres A3`, `výkres měřítko 2:1`: rozbor `parseAgentText` → `applyDrawingCmd` nad kopií dokumentu),
 *  2. spočítá list po příkazu stejně jako kontrola listu (`overlapsAll` nad poznámkami se sloučenými Chytrými kótami),
 *  3. nabídne jen příkaz, se kterým překryvů ubude (nejlépe na 0) a list se vejde (žádné ✗ / „pohledy se nevejdou“);
 *     když nepomůže žádný, řekne to poctivě a příkaz nejmenuje.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { DrawingCompute, DrawingExtras } from "../drawing-agent";
import { NO_TRIALS } from "../w28rychlost/big-sheet";
import { warmDoc } from "../w28rychlost/warm-asm";
import { noteBug, quiet } from "../w28hlaseni/quiet";

const FORMATS = ["A4", "A3", "A2", "A1", "A0"] as const;

/** kandidátní příkazy (kanonický český zápis = vstup parseru; text rady se přeloží) – nejmenší změna napřed */
export function layoutCandidates(sheet: string, scale: number): { cmd: string; say: string }[] {
  const out: { cmd: string; say: string }[] = [];
  const fi = FORMATS.indexOf(sheet as (typeof FORMATS)[number]);
  const bigger = fi >= 0 ? FORMATS.slice(fi + 1, fi + 3) : [];
  const STD = [50, 20, 10, 5, 2, 1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100, 1 / 200];
  const smaller = STD.filter((s) => s < scale - 1e-9).slice(0, 2);
  const lab = (s: number) => (s >= 1 ? `${Math.round(s * 100) / 100}:1` : `1:${Math.round((1 / s) * 100) / 100}`);
  for (let i = 0; i < 2; i++) {
    if (bigger[i]) out.push({ cmd: `výkres ${bigger[i]}`, say: tr("výkres {0}", bigger[i]) });
    if (smaller[i] !== undefined) out.push({ cmd: `výkres měřítko ${lab(smaller[i])}`, say: tr("výkres měřítko {0}", lab(smaller[i])) });
  }
  return out;
}

export type LayoutFix = { say: string; before: number; after: number } | { tried: string[]; before: number } | { /** list je na zkoušky moc velký */ lines: number; next: string };

/**
 * Zkusí kandidáty na listu `idx` (aktivní list se na dobu zkoušky přepne a vrátí). `before` = překryvy listu teď.
 * Vrací nejlepší příkaz se sníženým počtem, jinak seznam zkoušených příkazů (nic nepomohlo); null = nic ke zkoušce.
 */
/** zkouška běží (applyDrawingCmd uvnitř zkoušky nesmí spustit další zkoušku) */
let busy = false;

export async function layoutFix(doc: CadDoc, idx: number, compute: DrawingCompute, extras: DrawingExtras | undefined, before: number): Promise<LayoutFix | null> {
  const s = doc.drawings?.[idx];
  if (!s || before <= 0 || busy || doc.kind === "draft") return null;
  const [{ parseAgentText }, da, { withAnnotations }, { overlapsAll }] = await Promise.all([import("../agent"), import("../drawing-agent"), import("../drawing"), import("../w26vykres/frame-gap")]);
  const asIs = () => compute(doc, da.sheetMeta(doc, s, idx, extras), da.sheetOptions(s));
  await warmDoc(doc); // razítko nese revizi modelu: u velké sestavy po kouscích (VE28-02)
  const res0 = await asIs();
  const cands = layoutCandidates(res0.sheet.name, res0.scaleValue);
  if (!cands.length) return null;
  // sestava s desítkami tisíc součástí: každá zkouška = další celý list; rada se nesmí tiše vynechat, jen se řekne, že se nezkoušelo
  if (res0.polys.length > NO_TRIALS) return { lines: res0.polys.length, next: cands[0].say };
  const prev = da.activeSheet.get();
  da.activeSheet.set(s.id, false);
  busy = true;
  let best: { say: string; before: number; after: number } | null = null;
  try {
    for (const c of cands) {
      await asIs(); // zkoušky nesmí list samotný vytlačit z paměti – export by ho počítal znovu
      const op = parseAgentText(c.cmd).ops[0];
      if (!op || op.k !== "drawingCmd") continue;
      let doc2: CadDoc;
      try {
        const r = await da.applyDrawingCmd(doc, op.cmd, compute, extras ? { extras: () => extras } : {});
        if ((r.issues ?? []).some((x) => x.level === "error" || x.kind === "sheet-fit" || x.kind === "view-lost")) continue; // list se po příkazu nevejde
        doc2 = r.doc;
      } catch (bug0) {
        noteBug(bug0, "overlap-layout-fix.layoutFix");
        continue;
      }
      const s2 = doc2.drawings?.[idx];
      if (!s2) continue;
      const o2 = da.sheetOptions(s2);
      await warmDoc(doc2);
      const res = await compute(doc2, da.sheetMeta(doc2, s2, idx, extras), o2);
      const anns = o2.dimensions === "smart" && res.smart ? (da.mergeSmart(s2.annotations, o2, res.smart, false, res.views)?.annotations ?? s2.annotations) : s2.annotations;
      const after = overlapsAll(withAnnotations(res, anns));
      if (after < before && (!best || after < best.after)) best = { say: c.say, before, after };
      if (best?.after === 0) break;
    }
  } finally {
    busy = false;
    da.activeSheet.set(prev, false);
  }
  return best ?? { tried: cands.map((c) => c.say), before };
}

/** doplněk textu hlášení: ověřený příkaz s počty, nebo poctivě „nepomůže“ (bez příkazu k provedení) */
export function layoutFixNote(f: LayoutFix | null): string {
  if (!f) return "";
  if ("lines" in f) return tr("jiný formát ani měřítko MCAD nezkoušel, list je na to příliš velký (čar: {0}) – zkuste sami {1}, výkres stav pak ukáže, jestli překryvů ubylo; přehlednější je nakreslit podsestavy na vlastní listy", f.lines, f.next);
  if ("after" in f) return tr("oprava ověřená MCADem: {0} (překryvů na listu {1} → {2})", f.say, f.before, f.after);
  return tr("větší formát ani menší měřítko listu překryvy nesníží (MCAD zkusil: {0})", f.tried.join(", "));
}

/** napojení z engine/sheet-eval.ts a `výkres stav`: text hlášení + ověřená změna formátu / měřítka listu */
export async function withLayoutFix(text: string | null, doc: CadDoc, idx: number, compute: DrawingCompute, extras: DrawingExtras | undefined, before: number): Promise<string | null> {
  if (!text) return text;
  const note = layoutFixNote(await layoutFix(doc, idx, compute, extras, before).catch((bug0) => quiet(bug0, "overlap-layout-fix.note", null)));
  return note ? `${text}; ${note}` : text;
}
