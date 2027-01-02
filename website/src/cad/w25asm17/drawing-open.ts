/**
 * Kolo 17 (asm, S17-02): výkres sestavy, jejíž poslední kontrola kolizí našla skutečnou (nebo nevyhodnotitelnou) kolizi,
 * nesmí být „HOTOVO pro výrobu – … bez otevřených bodů“. Otevřená kolize i komponenta ze zastaralé kopie dílu (S17-01) jsou
 * otevřené body výstupu (R21) → stav PRACOVNÍ s razítkem. Kontrola, která platí pro dřívější stav sestavy (clash.stale),
 * se nepočítá – o té řekne `kolize` / `stav`.
 */
import { staleIn } from "./stale-guard";
import { clashStale, countClasses } from "../clash-class";
import { openPairs } from "../w26pohyb/clash-opts";
import { entryClashes } from "../clash-report";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Workspace } from "../engine/workspace";

export function asmDrawingOpenPoints(ws: Workspace, key: string, d: CadDoc): string[] {
  if (d.kind !== "assembly" || !d.components?.length) return [];
  const out: string[] = [];
  const entry = ws.asm.clash.get(key);
  if (entry && !clashStale(entry, d)) {
    const c = countClasses(entryClashes(entry, d));
    if (c.real) out.push(tr("sestava má skutečnou kolizi ({0}) – oprav polohu nebo geometrii dílu, nebo zapiš pracovní kontakt (kolize pravidlo …); pak kolize znovu", c.real));
    const left = openPairs(entry);
    if (left) out.push(tr("kontrola kolizí sestavy není hotová ({0} dvojic bez výsledku) – kolize pokračovat", left));
    if (c.undetermined) out.push(tr("kolize sestavy nevyhodnocena ({0} dvojic) – kolize znovu", c.undetermined));
  }
  const stale = staleIn(d, ws).filter((s) => s.stale.includes("geometry"));
  if (stale.length) out.push(tr("komponenta je starší kopie dílu (geometrie): {0} – sestava obnovit", stale.map((s) => s.comp.alias ?? s.comp.name).join(", ")));
  return out;
}

/**
 * Integrace kola 17: totéž pro výstup bez kontextu příkazu (soubory na konci běhu `--full` / `--formats`, `výkres ověřit
 * výstup`, „vše“ = listy celého dokumentu) – klíč stavu kolizí podle záložky téhož dokumentu (stejný objekt, jinak stejný
 * název sestavy). Bez záložky jen zastaralá kopie (kontrola kolizí bez klíče není k dispozici).
 */
export function asmDrawingOpenPointsOf(ws: Workspace, d: CadDoc): string[] {
  if (d.kind !== "assembly" || !d.components?.length) return [];
  const tabs = ws.tabs();
  const tab = tabs.find((t) => ws.docOf?.(t.id) === d) ?? (tabs.filter((t) => t.title === d.name && t.kind === "assembly").length === 1 ? tabs.find((t) => t.title === d.name && t.kind === "assembly") : undefined);
  return asmDrawingOpenPoints(ws, tab ? ws.docKey(tab.id) : "", d);
}
