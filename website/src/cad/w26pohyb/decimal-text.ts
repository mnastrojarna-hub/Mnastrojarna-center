/**
 * AU26-15 (vlna 26): desetinná čárka × oddělovač v textu entity skici. „23,5“ je číslo 23,5; „čára 0,0 10,0 10,10“ psaná jako
 * dvojice x,y by se přečetla jako tři čísla (0 · 10 · 10,1) a dala tiše jiný tvar. Nejednoznačný zápis se proto odmítne s radou.
 */
import { tr } from "../i18n";

const DEC = /^[+-]?\d+,\d+$/;
const clean = (t: string) => t.replace(/^[øØ⌀∅]/, "").replace(/(?:mm|°)$/i, "");
/** desetinná část, kterou v čísle nikdo nepíše (10,0 · 40,20) – tak vypadá dvojice souřadnic s čárkou */
const pairLike = (t: string) => /,\d*0$/.test(t);
/** „8,00“ nebo „4,07“: souřadnice se s nulou na začátku nepíše, čárka je tedy v celém řádku desetinná (výpis na pevný počet míst) */
const sureDecimal = (t: string) => /,0\d/.test(t);

/**
 * Hláška, když čísla entity vypadají jako dvojice x,y oddělené čárkou; null = zápis je jednoznačný. `kind` = kanonické slovo,
 * `tokens` = slova entity bez názvu, `at` = čísla volby „v“.
 */
export function ambiguousPairs(kind: string, tokens: readonly string[], at: readonly number[] | undefined): string | null {
  const nums = tokens.map(clean).filter((t) => /^[+-]?(?:\d+[.,]?\d*|[.,]\d+)$/.test(t));
  const say = (t: string) => tr("nejednoznačné číslo „{0}“ – čárka v čísle je desetinná ({1}); dvě čísla oddělte mezerou: {2}", t, t.replace(",", "."), t.replace(",", " "));
  if (["line", "polyline", "arc", "spline"].includes(kind) && nums.length >= 2 && nums.every((t) => DEC.test(t)) && nums.some(pairLike) && !nums.some(sureDecimal)) return say(nums.find(pairLike)!);
  // jedno číslo tam, kde patří dvě: poloha „v 5,5“, bod 5,5, obdélník 40,20 (čtverec 40,2 nikdo nepíše s čárkou bez výšky)
  if (at?.length === 1) {
    const i = tokens.findIndex((t) => DEC.test(clean(t)) && Number(clean(t).replace(",", ".")) === at[0]);
    return i >= 0 ? say(clean(tokens[i])) : tr("poloha potřebuje dvě čísla: v x y (zadáno jen {0})", at[0]);
  }
  if (kind === "point" && !at?.length && nums.length === 1) return DEC.test(nums[0]) ? say(nums[0]) : tr("bod potřebuje dvě čísla: bod x y");
  if (kind === "rect" && nums.length && DEC.test(nums[0]) && (nums.length === 1 || !/^[+-]?[\d.,]/.test(clean(tokens[1] ?? "")))) return say(nums[0]);
  return null;
}

const NUMBER = /^[+-]?(?:\d+[.,]?\d*|[.,]\d+)$/;
const val = (t: string) => Number(t.replace(",", "."));

/**
 * Souřadnice z pole („10; 20; 0“, „10,5 20“, „10, 20, 30“, „10,20,30“) → čísla. Mezi číslicemi je čárka desetinná, jakmile je
 * v textu jiný oddělovač (mezera, středník); „10,20,30“ (víc čárek bez mezer) jsou tři čísla. Jediná dvojice „10,20“ je
 * nejednoznačná → hláška, nikdy tichá volba.
 */
export function parseCoords(text: string): { ok: true; v: number[] } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  const t = text.trim();
  let parts = t.split(/\s*;\s*|\s+/).map((x) => x.replace(/^,|,$/g, "")).filter(Boolean);
  if (parts.length === 1) {
    const c = parts[0].split(",");
    if (c.length === 2 && !parts[0].includes(".") && c.every((x) => /\d$/.test(x))) return bad(tr("„{0}“ je nejednoznačné (číslo {1}, nebo dvě čísla?) – čísla oddělte středníkem nebo mezerou: {2}", t, t.replace(",", "."), c.join("; ")));
    if (c.length > 1) parts = c;
  }
  const wrong = parts.find((x) => !NUMBER.test(x.trim()));
  if (wrong !== undefined) return bad(tr("„{0}“ není číslo", wrong));
  return { ok: true, v: parts.map((x) => val(x.trim())) };
}

/** pole s pořadovými čísly („2, 5, 7“): celá kladná čísla; cokoli jiného = hláška (dřív se tiše zahodilo) */
export function parseIndexList(text: string): { ok: true; v: number[] } | { ok: false; error: string } {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const wrong = parts.find((x) => !/^\d+$/.test(x) || Number(x) < 1);
  if (wrong !== undefined) return { ok: false, error: tr("„{0}“ není pořadové číslo kusu – pište celá čísla od 1 oddělená čárkou, např. 2, 5, 7", wrong) };
  return { ok: true, v: [...new Set(parts.map(Number))].sort((a, b) => a - b) };
}
