/**
 * MG27-13: výkres existujícího modelu se kreslí z modelu, ne ručně po souřadnicích. Agent, který má v relaci, ve vstupech nebo
 * ve výstupní složce model a kreslí ho příkazy `2d čára / obdélník / kóta …`, vyrobí list bez vazby na model: po změně zůstane
 * starý a nic ho nezkontroluje. MCAD proto ručnímu kreslení textovou cestou řekne STOP a dá přesný příkaz výkresu z modelu.
 *
 * Platí jen pro příkazy z textové cesty (CLI, MCP, HTTP, `window.mcad`). Kreslení člověka v okně 2D výkresu se nepočítá.
 * Volně pokračuje:
 *  * úprava načteného výkresu (DXF, DWG, obrys z PDF) – `ext.source` a načtené entity,
 *  * stavební výkres: `2d účel stavba "půdorys 1. NP"` (ST28-01, pravidla v w28stavba/building.ts),
 *  * list, který zjevně není výkresem modelu: `2d účel skica|schéma|předloha|jiné "důvod"`. Účel se tiskne na okraj listu,
 *    zapíše se do protokolu jako otevřený bod ⚠ a odejde s hlášením – výjimka není nikdy potichu.
 *
 * Počítadlo (`CadDoc.draftHand`) leží mimo model výkresu: revize ani otisk listu se jím nemění.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { findCommand } from "../draft/commands";
import { draftEntityCount, type DraftModel } from "../draft/model";
import { sourceModels } from "../w26vykres/draft-source";
import type { PlotPage } from "../draft/layout/plot";
import { isBuilding } from "../w28stavba/building";

export type DraftPurpose = { kind: "sketch" | "schema" | "reference" | "building" | "other"; why: string };
declare module "../draft/model" {
  interface DraftDocExt {
    /** ručně kreslený list bez modelu: účel a důvod (MG27-13) */
    purpose?: DraftPurpose;
  }
}
/** model, ke kterému se list kreslí: otevřená záložka, nebo soubor */
export type NearModel = { name: string; assembly?: boolean; file?: string };

/** kreslicích příkazů, po kterých jde o výkres modelu, a po kterých jde o ruční výkres i bez známého modelu */
export const HAND_WITH_MODEL = 10;
export const HAND_ALONE = 40;
/** kolik načtených entit musí výkres mít, aby šlo o úpravu cizího výkresu */
const LOADED_MIN = 5;

export const MANUAL_CODE = "draft.manual-drawing";
export const PURPOSE_CODE = "draft.manual-purpose";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PURPOSE_CMD = new Set(["ucel", "purpose", "zweck"]);
const KIND: Record<string, DraftPurpose["kind"]> = {
  skica: "sketch", nacrt: "sketch", sketch: "sketch", skizze: "sketch",
  schema: "schema", diagram: "schema", schematic: "schema", schaltplan: "schema",
  predloha: "reference", reference: "reference", vorlage: "reference",
  stavba: "building", stavebni: "building", architektura: "building", pudorys: "building", building: "building", architecture: "building", floorplan: "building", bau: "building", architektur: "building", grundriss: "building",
  jine: "other", other: "other", andere: "other", anderes: "other",
};
const WHY_MIN = 10;
export const isPurposeCmd = (w: string | undefined) => PURPOSE_CMD.has(fold(w ?? ""));
export const purposeLabel = (k: DraftPurpose["kind"]) => ({ sketch: tr("skica"), schema: tr("schéma"), reference: tr("předloha"), building: tr("stavební výkres"), other: tr("jiné") })[k];
export const purposeText = (p: DraftPurpose) =>
  p.kind === "building" ? tr("stavební výkres: {0}", p.why) : tr("ručně kreslený 2D list bez vazby na model – {0}: {1}", purposeLabel(p.kind), p.why);

/**
 * Má účel listu provázet výstup jako ⚠? Stavební výkres je hotová věc, ne náhrada výkresu modelu (ST28-01); je-li ale v relaci
 * model dílu nebo sestavy, ⚠ zůstává – účel „stavba“ nesmí být cesta, jak výkres modelu obejít.
 */
export const purposeWarns = (p: DraftPurpose | undefined, docs: readonly CadDoc[] = []): p is DraftPurpose => !!p && (p.kind !== "building" || sourceModels(docs).length > 0);

/** `2d účel <druh> "důvod"` · `2d účel zrušit` · `2d účel` (výpis) */
export function runPurposeCmd(d: CadDoc & { draft: DraftModel }, args: readonly string[]): { doc: CadDoc; log: string[]; code?: string } {
  const now = d.draft.ext?.purpose;
  if (!args.length) return { doc: d, log: [now ? tr("· účel listu: {0}", purposeText(now)) : tr("· účel listu nezadán (ručně kreslených příkazů {0})", d.draftHand?.n ?? 0)] };
  if (/^(zrusit|clear|remove|entfernen)$/.test(fold(args[0]))) {
    const { purpose: _p, ...ext } = d.draft.ext ?? {};
    void _p;
    return { doc: { ...d, draft: { ...d.draft, ext } }, log: [tr("✓ účel listu zrušen")] };
  }
  const kind = KIND[fold(args[0])];
  const why = args.slice(1).join(" ").trim();
  if (!kind || why.length < WHY_MIN) throw new Error(tr("účel: 2d účel stavba \"půdorys, řez, profese…\" | 2d účel skica|schéma|předloha|jiné \"proč list nejde udělat z modelu\" (popis aspoň {0} znaků)", WHY_MIN));
  const purpose: DraftPurpose = { kind, why };
  return { doc: { ...d, draft: { ...d.draft, ext: { ...d.draft.ext, purpose } } }, ...(kind === "building" ? { log: [tr("✓ {0} – platí pravidla stavebního výkresu: názvy místností, legendy a výpisy nemají limit řádků; měřítko poznámek: 2d kótovací-styl měřítko-poznámek 1:100", purposeText(purpose))] } : { log: [`⚠ ${purposeText(purpose)}`], code: PURPOSE_CODE }) };
}

/** kreslí příkaz geometrii nebo kótu? (texty, hladiny, bloky a úpravy se nepočítají) */
export function drawsByHand(cmd: string, created: number): boolean {
  if (!created) return false;
  const g = findCommand(cmd)?.group;
  return g === "draw" ? !/^(TEXT|MTEXT|INSERT|IMAGE|BLOCK|XREF|PDF)/.test(cmd) : g === "annotate" && /^(DIM|LEADER|MLEADER|QDIM)/.test(cmd);
}

/** upravuje se načtený výkres (DXF / DWG / PDF)? */
const editsLoaded = (d: CadDoc & { draft: DraftModel }) => !!d.draft.ext?.source && draftEntityCount(d.draft) - (d.draftHand?.n ?? 0) >= LOADED_MIN;

export type HandState = { n: number; limit: number; model: NearModel | null };
/**
 * Překročil list mez ručního kreslení? `files` = modely ze vstupů a výstupní složky (čtou se, až když je potřeba);
 * bez modelu platí mez jen pro list bez zakázky a bez předlohy.
 */
export async function handDrawn(d: CadDoc & { draft: DraftModel }, docs: readonly CadDoc[], files?: () => Promise<NearModel | null>): Promise<HandState | null> {
  const n = d.draftHand?.n ?? 0;
  if (n < HAND_WITH_MODEL || d.draft.ext?.purpose || editsLoaded(d)) return null;
  const ms = sourceModels(docs);
  const m = ms.find((x) => x.name === d.draftSource?.name) ?? ms.find((x) => x.kind === "assembly") ?? ms[ms.length - 1];
  const model: NearModel | null = m ? { name: m.name, ...(m.kind === "assembly" ? { assembly: true } : {}) } : ((await files?.()) ?? null);
  if (model) return { n, limit: HAND_WITH_MODEL, model };
  return n >= HAND_ALONE && !d.job && !d.reference && !docs.some((x) => x.job || x.reference) ? { n, limit: HAND_ALONE, model: null } : null;
}

/** přesný postup, kterým list vznikne z modelu */
export function fromModelSteps(m: NearModel): string {
  const open = m.file ? tr("otevřít \"{0}\"", m.file) : tr("záložka \"{0}\"", m.name);
  return `${open} · ${m.assembly ? tr("výkres auto přehled") : tr("výkres auto")} · ${tr("výkres export pdf")}`;
}
export function handText(h: HandState): string {
  const exit = tr("Půdorys, řez nebo jiný stavební výkres: 2d účel stavba \"co list ukazuje\". Není-li to výkres modelu, zapište proč: 2d účel skica|schéma|předloha|jiné \"důvod\" (vytiskne se na list a nahlásí se)");
  if (h.model) return tr("STOP – výkres modelu udělá MCAD z modelu: {1}. Ručně kreslený list modelu „{0}“ nemá na model vazbu a po změně zůstane starý. {2}", h.model.file ?? h.model.name, fromModelSteps(h.model), exit);
  return tr("STOP – výkres udělá MCAD z modelu: otevřít \"soubor.mcad\" · výkres auto (sestava: výkres auto přehled) · výkres export pdf. Tady je {0} ručních kreslicích příkazů bez modelu, předlohy a zakázky; model není? zakázka začít výkres \"název\". {1}", h.n, exit);
}

/** účel listu na okraji tisku (dole, mimo rám) */
export function purposeOnPage(m: DraftModel, p: PlotPage): PlotPage {
  const u = m.ext?.purpose;
  if (!u || isBuilding(m)) return p;
  return { ...p, items: [...p.items, { k: "text", p: [8, 2.2], x: [1, 0], y: [0, 1], h: 2.2, s: purposeText(u), color: [224, 57, 48], font: "Standard" }] };
}
