/** Vlna 27 (MG27-06): průběh výpočtu listu velké sestavy z jádra – co se právě dělá a kolik dílů zbývá (nejvýš 8× za sekundu) */
import { tr } from "../i18n";

/** od kolika těles se výkres počítá po dílech (parts.ts); menší sestavy jdou celé přes jádro jako dřív */
export const BIG_SOLIDS = 100;

export type DrawStep = "parts" | "sheet" | "view" | "section" | "balloons" | "layout";
type Post = (step: DrawStep, done: number, total: number) => void;
let post: Post | null = null;
let last = 0;
let shown = "";
/** nastaví příjemce po dobu výpočtu; vrací zrušení */
export function onDrawStep(f: Post): () => void {
  post = f;
  last = 0;
  shown = "";
  return () => void (post = null);
}
export function drawStep(step: DrawStep, done: number, total: number): void {
  if (!post) return;
  const now = Date.now();
  if (step === shown && now - last < 125 && done < total) return;
  [last, shown] = [now, step];
  post(step, done, total);
}

/** popis kroku pro ukazatel v prohlížeči a `--progress` v CLI */
export function drawStepText(step: string, done: number, total: number): string {
  const n = Math.min(total, done + 1);
  if (step === "parts") return tr("Výkres: připravuji díly {0}/{1}", n, total);
  if (step === "sheet") return tr("Výkres: promítám pohled {0}/{1}", n, total); // menší sestava: pohled po pohledu (UK27-08)
  if (step === "view") return tr("Výkres: promítám díl {0}/{1}", n, total);
  if (step === "section") return tr("Výkres: řežu díl {0}/{1}", n, total);
  if (step === "balloons") return tr("Výkres: rozmisťuji pozice ({0})", total);
  return tr("Výkres: skládám list");
}
