/**
 * QA3-U77: asociativní polární pole a pole po dráze jako JEDNO vložení bloku „POLE-n“ s dalšími položkami (`arr.items` =
 * bod vložení a natočení každé kopie). Parametry pole se mění v panelu vlastností vložení (počet, úhel vyplnění, střed,
 * otáčení / počet nebo vzdálenost položek, zarovnání s dráhou) a položky se přepočtou – u pole po dráze z AKTUÁLNÍ dráhy.
 * Obsah bloku je společný všem položkám; „rozložit“ vrátí samostatné kopie, DXF zapíše položky jako samostatná vložení.
 */
import { tr } from "../../i18n";
import { editCurve, type EC } from "../edit/param";
import { angleOf, deg, rad, xfAngle, xfMove, xfMul, xfPt, xfRotate, type Affine } from "../geom";
import type { DraftEntity, DraftModel, Vec2 } from "../model";
import { normDeg } from "../units";
import type { DInsert, DInsertArr } from "./types";
import { insertXf } from "./util";

type Item = { p: Vec2; rot: number };

/** transformace polárního pole: n položek, vyplněný úhel [°] (360 = celý kruh), otáčet položky */
export function polarXfs(center: Vec2, n: number, fillDeg: number, rotate: boolean, ref: Vec2): Affine[] {
  const full = Math.abs(Math.abs(fillDeg) - 360) < 1e-9;
  const step = full ? fillDeg / n : fillDeg / (n - 1);
  const out: Affine[] = [];
  for (let k = 1; k < n; k++) {
    const m = xfRotate(rad(step * k), center);
    if (rotate) out.push(m);
    else {
      // bez otáčení: posun referenčního bodu výběru na otočenou polohu
      const r = [m[0] * ref[0] + m[2] * ref[1] + m[4], m[1] * ref[0] + m[3] * ref[1] + m[5]];
      out.push(xfMove(r[0] - ref[0], r[1] - ref[1]));
    }
  }
  return out;
}

/** transformace pole po dráze: položky v délkách `s` od začátku, základní bod B, zarovnat s tečnou */
export function pathXfs(ec: EC, s: number[], B: Vec2, align: boolean): Affine[] {
  const u0 = ec.lo;
  const t0 = angleOf(ec.tan(u0));
  return s.map((len) => {
    const u = ec.atLen(u0, len);
    const P = ec.at(u);
    const mv = xfMove(P[0] - B[0], P[1] - B[1]);
    return align ? xfMul(xfRotate(angleOf(ec.tan(u)) - t0, P), mv) : mv;
  });
}

/**
 * Délky položek po dráze (bez zdroje): Rozdělit = n položek po celé délce (uzavřená dráha bez zdvojení konce), Měřit = po
 * vzdálenosti d. Základní bod mimo začátek dráhy: zdroj na stanici 0 neleží → i tam patří kopie (B79).
 */
export function pathStations(ec: EC, method: "divide" | "measure", n: number, d: number, B: Vec2): number[] {
  const L = ec.len(ec.lo, ec.hi);
  let s: number[] = [];
  if (method === "divide") {
    const step = ec.periodic ? L / n : L / (n - 1);
    for (let i = 1; i < n; i++) s.push(step * i);
  } else {
    if (!(d > 0)) throw new Error(tr("vzdálenost položek musí být kladná"));
    for (let x = d; x <= L + 1e-9 * Math.max(1, L); x += d) {
      s.push(Math.min(x, L));
      if (s.length > 100000) throw new Error(tr("pole by mělo víc než 100 000 položek"));
    }
  }
  if (ec.periodic) s = s.filter((x) => x < L - 1e-9);
  const P0 = ec.at(ec.lo);
  if (Math.hypot(B[0] - P0[0], B[1] - P0[1]) > 1e-9 * Math.max(1, L)) s.unshift(0);
  return s;
}

/** položka = obraz vložení tuhým pohybem X (bod vložení a natočení) */
export const arrItem = (e: DInsert, X: Affine): Item => {
  const r = normDeg((e.rot ?? 0) + deg(xfAngle(X)));
  const k = Math.round(r * 1e9) / 1e9;
  return { p: xfPt(X, e.p), rot: Math.abs(k - Math.round(k)) < 1e-9 ? Math.round(k) % 360 : k };
};

/** položky polárního pole kolem středu (referenční bod = bod vložení) */
export function polarItems(e: DInsert, a: Pick<DInsertArr, "center" | "n" | "fill" | "rotate">): Item[] {
  const n = Math.max(2, Math.round(a.n ?? 2));
  return polarXfs(a.center ?? e.p, n, a.fill ?? 360, a.rotate !== false, e.p).map((X) => arrItem(e, X));
}

/** entita podle id v modelovém prostoru nebo v rozvrženích */
export function findDraftEntity(m: DraftModel, id: string): DraftEntity | undefined {
  return m.entities.find((x) => x.id === id) ?? (m.layouts ?? []).flatMap((l) => l.entities).find((x) => x.id === id);
}

/** křivka dráhy pole (null = dráha ve výkresu není nebo není křivkou s konečnou délkou) */
export function arrayPathCurve(m: DraftModel, id: string | undefined): EC | null {
  const path = id ? findDraftEntity(m, id) : undefined;
  const ec = path ? editCurve(path, { model: m }) : null;
  return ec && Number.isFinite(ec.lo) && Number.isFinite(ec.hi) ? ec : null;
}

/** položky pole po dráze z aktuální dráhy; null = dráha chybí */
export function pathItems(e: DInsert, a: DInsertArr, m: DraftModel, blockBase: Vec2): Item[] | null {
  const ec = arrayPathCurve(m, a.path);
  if (!ec) return null;
  const B = xfPt(insertXf(e, blockBase), a.base ?? blockBase);
  const s = pathStations(ec, a.method ?? "divide", Math.max(2, Math.round(a.count ?? 2)), a.dist ?? 0, B);
  return pathXfs(ec, s, B, a.align !== false).map((X) => arrItem(e, X));
}

/** Přepočet položek po změně parametrů nebo vložení; pole po dráze bez dráhy si nechá dosavadní položky. */
export function recomputeArr(e: DInsert, m: DraftModel, blockBase: Vec2): DInsert {
  const a = e.arr;
  if (!a) return e;
  if (a.kind === "polar") return { ...e, arr: { ...a, items: polarItems(e, a) } };
  const items = pathItems(e, a, m, blockBase);
  return items ? { ...e, arr: { ...a, items } } : e;
}

/** počet položek vložení (MINSERT: sloupce × řádky, asociativní pole: vložení + položky) */
export const insertItemCount = (e: Pick<DInsert, "cols" | "rows" | "arr">): number => (e.arr ? 1 + e.arr.items.length : Math.max(1, e.cols ?? 1) * Math.max(1, e.rows ?? 1));
