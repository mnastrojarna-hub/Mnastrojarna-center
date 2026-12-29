/**
 * Textové zadání hustoty a hmotnosti kusu (vlna 27, MG27-04): `hustota 0,6 [g/cm³ | kg/m³]`, `hmotnost 3,25 [kg | g]`,
 * `hustota auto` / `hmotnost auto` = zrušit vlastní hodnotu. Číslo s čárkou i tečkou, i výraz (`(12,5+3)/2`). Totéž čte
 * komponenta sestavy (`sestava komponenta "X" hustota …`) a pole v oknech (jen číslo / výraz, jednotka je v popisku).
 */
import { evalExpr } from "./params";
import { tr } from "./i18n";
import { DENSITY_MAX, validDensity, validMass } from "./mass-model";

export type MassField = "density" | "massEach";
const OFF = /^(auto|automaticky|podle-t[rř][ií]dy|zrušit|zrusit|off|none|aus|automatisch)$/i;
const UNIT: Record<MassField, [RegExp, number][]> = {
  density: [[/kg\/(m3|m³|dm3|dm³|l)$/i, 1], [/g\/(cm3|cm³|ccm)$/i, 1], [/t\/(m3|m³)$/i, 1]],
  massEach: [[/kg$/i, 1], [/g$/i, 0.001]],
};

/** hodnota pole; null = zrušit. Mimo meze nebo nečíslo = chyba s příkladem. */
export function massValue(field: MassField, text: string): number | null {
  let s = text.trim();
  if (OFF.test(s)) return null;
  let k = 1;
  for (const [re, f] of UNIT[field]) {
    if (!re.test(s)) continue;
    k = /^.*kg\/(m3|m³)$/i.test(s) ? 0.001 : f;
    s = s.replace(re, "").trim();
    break;
  }
  let v: number;
  try {
    v = evalExpr(s.replace(/(\d),(\d)/g, "$1.$2"), {}) * k;
  } catch {
    v = NaN;
  }
  v = Math.round(v * 1e9) / 1e9;
  if (field === "density" ? !validDensity(v) : !validMass(v))
    throw new Error(field === "density" ? tr("hustota: čekám číslo v g/cm³ od 0 do {0} (např. hustota 0,6 nebo hustota 600 kg/m3) nebo auto, ne „{1}“", DENSITY_MAX, text.trim()) : tr("hmotnost: čekám hmotnost jednoho kusu v kg (např. hmotnost 3,25 nebo hmotnost 850 g) nebo auto, ne „{0}“", text.trim()));
  return v;
}
export const parseMassValue = (field: MassField, tokens: readonly string[]): number | null => massValue(field, tokens.join(" "));

/** řádek protokolu ke změně */
export const massSaid = (field: MassField, v: number | null, fmt: (n: number) => string): string =>
  field === "density" ? (v === null ? tr("hustota podle třídy materiálu") : tr("vlastní hustota {0} g/cm³", fmt(v))) : v === null ? tr("hmotnost kusu z objemu a hustoty") : tr("hmotnost kusu {0} kg (zadaná ručně)", fmt(v));
