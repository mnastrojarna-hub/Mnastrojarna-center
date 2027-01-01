/**
 * Vlna 25 kolo 15 (stopa drw6, bod 6 – postřeh cizího agenta kola 14, T04): `výkres dokótovat` u 2 děr kruhového pole
 * (`díra 6 hloubka 10 v 30 0` + `pole kruhové 2 osa Z v 0 0 0`) doplnil kótu `a9 70 (poloha Díra 2 – X 30)` – vzdálenost
 * díry od protější hrany čela (x = −40) přes středovou díru, ne roztečnou kružnici Ø60 ze zadání.
 * Základna té kóty: protější hrana horního čela (x = −40) → díra x = 30 = 70. Kontrola kót (dim-complete.ts) přitom polohu
 * díry kruhového pole uzná i Ø roztečné kružnice (`pcd`), jen doplnění ji nikdy nenavrhlo – Chytré kóty dávají Ø roztečné
 * kružnice až od 3 děr (proložení kružnice), pole 2× tak skončilo u délkové kóty od hrany.
 * Oprava: doplnění zkusí Ø roztečné kružnice jako první návrh (pcdSuggest níže); Chytré kóty (drawing-dims.ts) beze změny.
 */
import { tr } from "../i18n";
import type { Vec2, Vec3 } from "../types";

type PcdReq = { center: Vec3; d: number; dir: Vec3; ang?: number; partAxis?: boolean; n?: number };
type PcdView = { key: string; cam?: { d: Vec3; x: Vec3 }; brk?: unknown };
export type PcdCallout = { kind: "callout"; view: string; tip: Vec2; at: Vec2; lines: string[]; circle: { c: Vec2; r: number } };

/**
 * `výkres dokótovat` (drawing-dimcheck.ts fillDims): poloha výchozí díry kruhového pole se nejdřív zkusí jako popis Ø roztečné
 * kružnice s kružnicí pole (jako Chytré kóty, drawing-dims.ts) v pohledu podél osy pole; doplnění ho ponechá, jen když ho
 * kontrola kót uzná (pcdFact: střed pole na listu určený – osa souměrnosti, kóta ke středu nebo obrys dílu), jinak zůstane
 * dosavadní délková kóta. Natočené pole (`ang`) ne – tam Ø nestačí (úhel dodává Chytré kóty / pcd-angle).
 * `proj` = souřadnice pohledu (projQ), tytéž jako popis s odkazem na listu.
 */
export function pcdSuggest(p: PcdReq | undefined, views: readonly PcdView[], proj: (cam: { d: Vec3; x: Vec3 }, q: Vec3) => Vec2): PcdCallout | null {
  if (!p || (p.ang !== undefined && p.n === undefined) || !(p.d > 1e-6)) return null;
  const along = views.filter((x) => x.cam && !x.brk && Math.abs(x.cam.d[0] * p.dir[0] + x.cam.d[1] * p.dir[1] + x.cam.d[2] * p.dir[2]) > 0.999);
  // okna klece jsou vidět jen v příčném řezu – kružnice patří tam, kde výřezy leží
  const v = (p.n ? along.find((x) => x.key.startsWith("cut:")) : undefined) ?? along[0];
  if (!v?.cam) return null;
  const c = proj(v.cam, p.center);
  const r = p.d / 2;
  const tip: Vec2 = [c[0] + r * Math.SQRT1_2, c[1] - r * Math.SQRT1_2];
  const off = Math.min(15, Math.max(5, 0.25 * r));
  const d = String(Math.round(p.d * 1000) / 1000).replace(".", ",");
  return { kind: "callout", view: v.key, tip, at: [tip[0] + off, tip[1] - off], lines: [`Ø${d}`, ...(p.n ? [tr("{0}× rovnoměrně", p.n)] : []), ...(p.ang !== undefined ? [tr("první díra {0}° od osy", String(p.ang).replace(".", ","))] : [])], circle: { c, r } };
}
