/**
 * Závěr výpočtu není chyba programu: „bezpečnost 0,8“ nebo „tlak nestačí“ říká něco o návrhu. Agent má změnit díl, ne hlásit
 * závadu – proto má běh, ve kterém nic jiného otevřeného není, vlastní pravidlo P a do hlášení chyb nejde.
 */
import { tr } from "../i18n";

const AREA = "(?:strength|flow|heat|couple|tunnel|hydro|pneu|flight|system|wingload|airframe|print|turbo|circuit)";
const BAD = new RegExp(`^(?:${AREA}\\.(?:channel-)?fail|strength\\.(?:overload|fatigue)|motion\\.proof-fail)$`);
const ROUGH = new RegExp(`^(?:${AREA}\\.(?:channel-)?warn|strength\\.(?:mesh|no-limit))$`);

/** "bad" = návrh nevyhovuje, "rough" = číslo je jen orientační, null = nejde o závěr výpočtu */
export const calcVerdict = (code: string | undefined): "bad" | "rough" | null => (!code ? null : BAD.test(code) ? "bad" : ROUGH.test(code) ? "rough" : null);

/** běh, jehož všechny ✗ a ⚠ jsou závěry výpočtů; null = žádné nejsou, nebo je otevřené i něco jiného */
export function calcOnly(entries: readonly { level: string; code?: string }[]): "bad" | "rough" | null {
  const open = entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => calcVerdict(e.code));
  return !open.length || open.includes(null) ? null : open.includes("bad") ? "bad" : "rough";
}

/** řádek P (co teď) pro takový běh */
export function calcRule(v: "bad" | "rough", stopped: boolean): string {
  const what =
    v === "bad"
      ? tr("díl výpočtu nevyhovuje – to je výsledek, ne chyba programu: změň návrh podle rady u hlášky a výpočet zopakuj; jako chybu to nehlas a díl nevydávej za hotový")
      : tr("výpočet je jen orientační – to je výsledek, ne chyba programu: doplň údaj nebo zpřesni výpočet podle rady u hlášky; jako chybu to nehlas");
  return what + (stopped ? tr(" · přísný běh se u závěru zastavil, řádky za ním se neprovedly") : "");
}
