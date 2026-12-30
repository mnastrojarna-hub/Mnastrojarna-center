/** číslo do textu (zaokrouhlené, čárka mimo angličtinu) – vyňato z agent-asm.ts, VE28-11: jádro kvůli němu nemusí stahovat příkazy sestavy */
import { getLang } from "../i18n";

export const fmt = (n: number, d = 2): string => {
  if (!Number.isFinite(n)) return "–";
  const s = String(Math.round(n * 10 ** d) / 10 ** d || 0);
  return getLang() === "en" ? s : s.replace(".", ",");
};
