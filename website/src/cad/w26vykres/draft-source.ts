/**
 * Vlna 26 (N20-10): samostatný 2D list se po změně modelu sám nepřekreslí. List si proto pamatuje, podle které revize modelu
 * vznikl (`2d zdroj "Díl"`), a když je model novější, řekne to – v textu při `2d stav`, tisku a exportu, v aplikaci štítkem.
 * Nic se nemění samo: list upraví člověk (nebo agent) a potvrdí `2d zdroj potvrdit`. Porovnává se revize modelu bez náhodných id
 * (stejná v prohlížeči i v CLI) a zvlášť údaje dílu do razítka (název, číslo, materiál). Čisté funkce.
 */
import { fmtDate, modelId } from "../doc-outputs";
import { tr } from "../i18n";
import type { CadDoc, DraftSource } from "../types";

export type SourceState = { state: "none" | "ok" | "outdated" | "closed"; src?: DraftSource; now?: string; dataOnly?: boolean };

const isModel = (d: CadDoc) => d.kind !== "draft";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function sourceOf(model: CadDoc, at: string): DraftSource {
  const id = modelId(model);
  return { name: model.name, ...(model.kind === "assembly" ? { kind: "assembly" as const } : {}), rev: id.rev, data: id.data, at };
}
export const withSource = (d: CadDoc, src: DraftSource | null): CadDoc => {
  const { draftSource: _s, ...rest } = d;
  void _s;
  return src ? { ...rest, draftSource: src } : rest;
};
/** modely, ze kterých může list být (díly a sestavy v záložkách) */
export const sourceModels = (docs: readonly CadDoc[]): CadDoc[] => docs.filter((d) => isModel(d) && (d.features.length > 0 || (d.components?.length ?? 0) > 0));

export function sourceState(d: CadDoc, docs: readonly CadDoc[]): SourceState {
  const src = d.draftSource;
  if (!src) return { state: "none" };
  const hit = docs.filter((m) => isModel(m) && same(m.name, src.name) && (m.kind === "assembly") === (src.kind === "assembly"));
  if (!hit.length) return { state: "closed", src };
  const ids = hit.map(modelId);
  if (ids.some((i) => i.rev === src.rev && i.data === src.data)) return { state: "ok", src, now: src.rev };
  const id = ids.find((i) => i.rev === src.rev) ?? ids[0];
  return { state: "outdated", src, now: id.rev, ...(id.rev === src.rev ? { dataOnly: true } : {}) };
}

/** text upozornění „list je starší než model“ (null = list odpovídá, nebo není s čím porovnat) */
export function draftOutdatedText(s: SourceState): string | null {
  if (s.state !== "outdated" || !s.src) return null;
  const what = s.dataOnly ? tr("změnil se název, číslo nebo materiál") : tr("model je teď {0}", s.now!);
  return tr("2D list je starší než model „{0}“: nakreslen podle {1} ({2}), {3} – list se sám nepřekresluje, zkontrolujte ho a pak potvrďte (2d zdroj potvrdit)", s.src.name, s.src.rev, fmtDate(s.src.at), what);
}
export function sourceLine(s: SourceState): string {
  if (s.state === "none") return tr("zdrojový model: nezadán – 2d zdroj \"<díl nebo sestava>\" pohlídá, že list není starší než model");
  if (s.state === "closed") return tr("zdrojový model: „{0}“ {1} ({2}) – není otevřený, revizi nejde porovnat", s.src!.name, s.src!.rev, fmtDate(s.src!.at));
  if (s.state === "ok") return tr("zdrojový model: „{0}“ {1} – list odpovídá nynějšímu modelu", s.src!.name, s.src!.rev);
  return tr("zdrojový model: „{0}“ – list podle {1}, model {2}", s.src!.name, s.src!.rev, s.now!);
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const CMD = new Set(["zdroj", "source", "quelle"]);
const CONFIRM = new Set(["potvrdit", "confirm", "bestatigen"]);
const DROP = new Set(["zrusit", "odebrat", "clear", "remove", "entfernen", "losen"]);
export const isSourceCmd = (w: string | undefined) => CMD.has(fold(w ?? ""));
/** příkazy, u kterých se hlásí starší list */
export const checksSource = (w: string | undefined) => /^(stav|status|zustand|tisk|tisknout|plot|print|drucken|export(ovat|ieren)?|export-pdf|dxfout|saveas)$/.test(fold(w ?? ""));

/** `2d zdroj ["model" | potvrdit | zrušit]` → nový dokument a řádky protokolu */
export function runSourceCmd(d: CadDoc, args: readonly string[], docs: readonly CadDoc[], at: string): { doc: CadDoc; log: string[] } {
  const models = sourceModels(docs);
  const names = models.map((m) => `„${m.name}“`).join(", ");
  if (!args.length) return { doc: d, log: [tr("· {0}", sourceLine(sourceState(d, docs)))] };
  if (args.length === 1 && DROP.has(fold(args[0]))) return { doc: withSource(d, null), log: [tr("✓ list už není svázaný s modelem")] };
  const confirm = args.length === 1 && CONFIRM.has(fold(args[0]));
  const want = confirm ? d.draftSource?.name : args.join(" ");
  if (!want) throw new Error(tr("2d zdroj potvrdit: list nemá zdrojový model – 2d zdroj \"<díl nebo sestava>\""));
  const kind = confirm ? d.draftSource?.kind : undefined;
  const hit = models.filter((m) => same(m.name, want) && (!confirm || (m.kind === "assembly") === (kind === "assembly")));
  if (!hit.length) throw new Error(models.length ? tr("2d zdroj: model „{0}“ není otevřený v záložce – otevřené: {1}", want, names) : tr("2d zdroj: model „{0}“ není otevřený v záložce", want));
  const old = d.draftSource;
  const src = sourceOf(hit[0], at);
  if (confirm && old) return { doc: withSource(d, src), log: [old.rev === src.rev && old.data === src.data ? tr("✓ list odpovídá modelu „{0}“ {1}", src.name, src.rev) : tr("✓ potvrzeno: list odpovídá modelu „{0}“ {1} (dřív {2})", src.name, src.rev, old.rev)] };
  return { doc: withSource(d, src), log: [tr("✓ list je podle modelu „{0}“ {1} – po změně modelu se ohlásí, že je starší", src.name, src.rev)] };
}
