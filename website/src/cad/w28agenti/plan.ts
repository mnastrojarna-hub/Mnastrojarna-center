/**
 * Úkol → skript MCADu (vlna 28, AG28-01): z věty zadání, strukturovaného dílu, sestavy nebo hotového skriptu složí model a
 * výkres. Bez Node a bez jádra – používá ho místní běh (task-run.ts) i vzdálený MCP pluginu (remote.ts).
 */
import { tr } from "../i18n";
import { fitsOfBrief, nameFromBrief, readBrief } from "./brief-read";
import { DEFAULT_GENERAL, generalOfBrief, noDrawingLines, saysNoDrawing, scriptHasSpec } from "./no-drawing";
import { assemblyLines, autoNumber, cleanText, partLines, sheetLines, type PartSpec, type PlacedPart } from "./task-spec";

export type TaskGoal = "package" | "model" | "drawing" | "assembly";
export type TaskInput = { goal: TaskGoal; brief?: string; name?: string; part?: PartSpec; parts?: PlacedPart[]; script?: string; /** STEP / .mcad jako vstup výkresu */ file?: string; author?: string; drawing_number?: string; out?: string };

export const slugOf = (s: string) => s.replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).toLowerCase() || "balik";

const hasSheet = (s: string) => /^\s*(?:výkres|vykres|drawing|zeichnung)(?=\s|$)/imu.test(s);
export const hasHandover = (s: string) => /^\s*(?:předat|predat|deliver|übergeben|ubergeben)(?=\s|$)/imu.test(s);

/** název úkolu: pole name, název dílu, první nový dokument skriptu, první slova zadání */
export function taskName(i: Pick<TaskInput, "name" | "part" | "script" | "brief">): string {
  const doc = /^\s*(?:nov[ýá]|nov[ya]|new|neue?s?)\s+(?:\p{L}+\s+)?["„“]([^"“”]+)["“”]/imu.exec(i.script ?? "")?.[1];
  return cleanText(i.name ?? i.part?.name ?? doc ?? nameFromBrief(i.brief ?? ""));
}

export type Plan = { kind: string; name: string; model: string; drawing: string[]; assumed: string[]; assembly: boolean; /** BD28-14: díl jde ven jen jako model – `drawing` = tolerance, barvy, legenda */ noDrawing?: true };

export function plan(i: TaskInput, slug: string): Plan | { missing: string[]; part: PartSpec | null; assumed: string[] } {
  const author = cleanText(i.author ?? "") || "MCAD";
  const assumed: string[] = [];
  const name = taskName(i) || tr("Díl");
  const autoNo = !i.drawing_number && !i.part?.drawing_number;
  const number = cleanText(i.drawing_number ?? i.part?.drawing_number ?? "") || autoNumber(slug);
  let noDrawing = !i.parts && i.goal === "package" && saysNoDrawing(i.brief);
  const title = () => {
    if (i.goal === "model" || noDrawing) return;
    if (autoNo) assumed.push(i.parts ? tr("čísla výkresů přidělil MCAD ({0} …) – vlastní zadej v drawing_number", number) : tr("číslo výkresu {0} přidělil MCAD – vlastní zadej v drawing_number", number));
    if (!i.author) assumed.push(tr("v razítku je „kreslil: MCAD“ – jméno zadej v author"));
  };
  if (i.script !== undefined) {
    const fixed = i.script;
    title();
    const fits = i.brief ? fitsOfBrief(i.brief).fits : [];
    const asm = /^\s*(?:nová|nova|new|neue)\s+(?:sestava|assembly|baugruppe)/imu.test(fixed);
    const own = hasSheet(fixed);
    if (!asm && !own && (noDrawing || (i.goal === "model" && scriptHasSpec(fixed)))) {
      const g = /^\s*(?:tolerance|toleranz)\s+(?:obecná|general|allgemein)/imu.test(fixed);
      if (!g) assumed.push(tr("obecná tolerance {0} – zadání ji neuvádí", DEFAULT_GENERAL));
      const body = fixed.split(/\r?\n/).filter((l) => !hasHandover(l) && !/^\s*(?:bez\s+výkresu|without\s+drawing|ohne\s+zeichnung)\s+(?:balíček|step|package|paket)/iu.test(l));
      return { kind: "model", name, model: body.join("\n"), drawing: [...(g ? [] : [`tolerance obecná ${DEFAULT_GENERAL}`]), ...noDrawingLines(null)], assumed, assembly: false, noDrawing: true };
    }
    return { kind: asm ? "sestava" : "model", name, model: fixed.split(/\r?\n/).filter((l) => !hasHandover(l)).join("\n"), drawing: [...(own ? [] : asm ? ["výkres auto"] : ["výkres z modelu"]), ...(asm ? [] : fits.map((f) => `výkres tolerance Ø${String(f.d).replace(".", ",")} ${f.fit}`)), ...(own ? [] : [`výkres razítko číslo="${number}" kreslil="${author}"`])], assumed, assembly: asm };
  }
  if (i.parts) {
    const a = assemblyLines(name, i.parts, slug, author);
    title();
    return { kind: "sestava", name, model: a.model.join("\n"), drawing: a.drawing, assumed, assembly: true };
  }
  let part = i.part ?? null;
  let whole = false;
  if (!part) {
    const r = readBrief(i.brief ?? "");
    if (!r.part || r.missing.length) return { missing: r.missing, part: r.part, assumed: r.assumed };
    part = r.part;
    whole = !!r.whole;
    assumed.push(...r.assumed);
  }
  // uložení ze zadání patří na výkres, i když ho agent do dílu nezapsal
  const fits = fitsOfBrief(i.brief ?? "").fits.map((f) => ({ diameter: f.d, fit: f.fit }));
  const tolerances = [...(part.tolerances ?? []), ...fits.filter((f) => !part!.tolerances?.some((t) => Math.abs(t.diameter - f.diameter) < 1e-6) && !part!.segments?.some((s) => s.fit === f.fit && Math.abs(s.diameter - f.diameter) < 1e-6))];
  const all: ReturnType<typeof generalOfBrief> = whole ? { faces: [], missing: [] } : generalOfBrief(i.brief ?? "", part);
  // strana jmenovaná v zadání platí i pro výkres – značka jde do modelu a list si ji bere odtud
  if (!part.faces?.length && all.faces.length) part = { ...part, faces: all.faces };
  const asked = !!(tolerances.length || part.general_tolerance || part.roughness || part.faces?.length || part.surfaces?.length || all.general_tolerance);
  noDrawing ||= i.goal === "model" && asked;
  // strana v poli faces drsnost ze zadání vysvětluje; údaj bez místa se nevynechá mlčky ani na výkrese
  const open = i.part?.faces?.some((f) => f.roughness !== undefined) ? [] : all.missing;
  if (open.length) return { missing: open, part, assumed };
  if (noDrawing) {
    const p: PartSpec = { ...part, ...(tolerances.length ? { tolerances } : {}), general_tolerance: part.general_tolerance ?? all.general_tolerance ?? DEFAULT_GENERAL, ...((part.roughness ?? all.roughness) ? { roughness: part.roughness ?? all.roughness } : {}) };
    if (!part.general_tolerance && !all.general_tolerance) assumed.push(tr("obecná tolerance {0} – zadání ji neuvádí", DEFAULT_GENERAL));
    return { kind: "model", name, model: partLines(p).join("\n"), drawing: noDrawingLines(p), assumed, assembly: false, noDrawing: true };
  }
  title();
  // obecná tolerance a drsnost ze zadání patří i do razítka výkresu
  part = { ...part, ...((part.general_tolerance ?? all.general_tolerance) ? { general_tolerance: part.general_tolerance ?? all.general_tolerance } : {}), ...((part.roughness ?? all.roughness) ? { roughness: part.roughness ?? all.roughness } : {}) };
  return { kind: "model", name, model: partLines(part).join("\n"), drawing: sheetLines({ ...part, ...(tolerances.length ? { tolerances } : {}) }, { number, author }), assumed, assembly: false };
}
