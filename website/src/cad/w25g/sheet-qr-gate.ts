/**
 * Vlna 25 kolo 7 (stopa qr, nález ver6 N1 P1): QR kód na listu výkresu je součást verdiktu `předat` – VŽDY, i bez slova
 * `odkaz` a v dalším procesu. Dřív `předat pdf step` vydal HOTOVO a J verified=1 i s QR na rozbitý odkaz (stránka /s 404),
 * na odkaz zneplatněný v témže běhu nebo na cizí adresu (`výkres qr odkaz "https://example.invalid/s#…"`).
 *
 * Kontrola každého listu, který QR nese:
 *  1. list se vykreslí jádrem (tatáž geometrie jde do PDF, SVG, DXF i tisku) a QR se z plných modulů listu DEKÓDUJE
 *     nezávislým dekodérem (w25a15b/qr-decode.ts – jiná cesta výpočtu než kodér cad/qr.ts);
 *  2. dekódovaný text se porovná s adresou QR v údajích listu (nesouhlas = vadný QR na listu);
 *  3. dekódovaný odkaz se OVĚŘÍ JAKO PŘÍJEMCE (`odkaz ověřit` – stažení, dešifrování, stránka odkazu), pokud to není
 *     tentýž odkaz, který předání právě ověřilo (`předat … odkaz`); odkaz na dokument musí nést TENTO dokument (název)
 *     v aktuálním stavu (bez ⚠ share.stale).
 * Nesouhlas nebo neověřitelný QR = otevřený bod → předání BLOKOVÁNO, ✗ `handover.qr-mismatch` (hlásí se samo – A19).
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Entry } from "../engine/protocol-types";
import type { OpCtx } from "../engine/ops/util";
import { noteBug } from "../w28hlaseni/quiet";

export type QrSub = (text: string) => Promise<{ ok: boolean; codes: string[]; texts: string[]; errors: string[] }>;
export type QrGateRow = { sheet: string; url: string; decoded: string | null; ok: boolean; why?: string };
export type QrGate = { rows: QrGateRow[]; open: string[]; /** ověřený odkaz QR (pro záznam předání / hlavičku J), jen když všechny QR prošly */ verified: string | null };

type Fill = { pts: [number, number][]; fill?: boolean };

/** dekóduje QR z plných obdélníků listu v obdélníku `box` (mm listu, y dolů); null = nečitelný */
export async function decodeSheetQr(polys: readonly Fill[], box: { x: number; y: number; w: number; h: number }): Promise<string | null> {
  const { decodeQrMatrix, matrixFromFills } = await import("../w25a15b/qr-decode");
  const fills = polys.filter((p) => p.fill).map((p) => p.pts);
  try {
    return decodeQrMatrix(matrixFromFills(fills, { x: box.x - 0.5, y: box.y - 0.5, w: box.w + 1, h: box.h + 1 })).text;
  } catch (bug0) {
    noteBug(bug0, "sheet-qr-gate.decodeSheetQr");
    return null;
  }
}

/** QR kódy listů dokumentu tak, jak jsou NA LISTU (vykresleno jádrem a dekódováno) */
export async function sheetQrs(ctx: OpCtx, doc: CadDoc): Promise<{ sheet: string; url: string; decoded: string | null }[]> {
  const list = doc.drawings ?? [];
  if (!list.some((s) => (s.meta as { qr?: { url?: string } } | undefined)?.qr?.url)) return [];
  const { sheetMeta, sheetOptions } = await import("../drawing-agent");
  const out: { sheet: string; url: string; decoded: string | null }[] = [];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const url = (s.meta as { qr?: { url?: string } } | undefined)?.qr?.url;
    if (!url) continue;
    const res = (await ctx.host.kernel.drawing(doc, sheetMeta(doc, s, i) as never, sheetOptions(s) as never)) as unknown as { polys: Fill[]; qr?: { x: number; y: number; w: number; h: number } };
    // QR se na list nevešel (⚠ drawing.warning u listu) – na listu ani v PDF není, není co ověřovat
    if (!res.qr) continue;
    out.push({ sheet: s.name, url, decoded: await decodeSheetQr(res.polys, res.qr) });
  }
  return out;
}

const linkEntry = (entries: readonly Entry[], from: number): Entry | undefined => entries.slice(from).reverse().find((e) => e.level === "measure" && e.code === "link");

/**
 * Brána QR pro `předat`. `verified` = odkaz, který předání právě ověřilo jako příjemce (`předat … odkaz`), jinak null.
 * Každý QR se dekóduje a ověří; vrací řádky, otevřené body (prázdné = vše v pořádku) a ověřený odkaz.
 */
export async function qrGate(ctx: OpCtx, doc: CadDoc, sub: QrSub, verified: string | null): Promise<QrGate> {
  const qrs = await sheetQrs(ctx, doc);
  const rows: QrGateRow[] = [];
  const checked = new Map<string, string | null>(); // odkaz → důvod selhání (null = ověřen)
  for (const q of qrs) {
    if (q.decoded === null) {
      rows.push({ ...q, ok: false, why: tr("QR na listu „{0}“ nejde přečíst (dekódovat) – nelze ověřit, kam vede; výkres qr smazat a výkres qr znovu", q.sheet) });
      continue;
    }
    if (q.decoded !== q.url) {
      rows.push({ ...q, ok: false, why: tr("QR na listu „{0}“ vede na {1}, údaj listu uvádí {2} – QR neodpovídá; výkres qr znovu", q.sheet, q.decoded, q.url) });
      continue;
    }
    const url = q.decoded;
    if (url === verified) {
      rows.push({ ...q, ok: true });
      continue;
    }
    if (!checked.has(url)) {
      const from = ctx.report.entries.length;
      const r = await sub(`odkaz ověřit ${url}`);
      const e = linkEntry(ctx.report.entries, from);
      const data = e?.data as { ok?: boolean; content?: { doc?: string }; name?: string } | undefined;
      let why: string | null = null;
      if (!r.ok || !data?.ok || r.codes.includes("share.link-broken")) why = tr("odkaz se jako příjemce neotevře ({0})", r.errors[0]?.replace(/^✗\s*/, "") ?? (r.codes.join(", ") || "-"));
      else if (r.codes.includes("share.stale")) why = tr("odkaz ukazuje starší stav dokumentu");
      else if (data.content?.doc !== undefined && data.content.doc !== doc.name) why = tr("odkaz nese jiný dokument „{0}“, ne „{1}“", data.content.doc, doc.name);
      checked.set(url, why);
    }
    const why = checked.get(url) ?? null;
    rows.push(why ? { ...q, ok: false, why: tr("QR na listu „{0}“ vede na {1}: {2} – nepředávat; předat odkaz (QR se převede na ověřený odkaz předání), nebo výkres qr smazat", q.sheet, url, why) } : { ...q, ok: true });
  }
  const open = rows.filter((x) => !x.ok).map((x) => x.why!);
  const ok = rows.filter((x) => x.ok).map((x) => x.url);
  return { rows, open, verified: !open.length && ok.length ? ok[ok.length - 1] : null };
}

/** řádek protokolu předání o QR na listech (prázdné, když list QR nemá) */
export function qrGateLines(g: QrGate): string[] {
  return g.rows.map((x) => (x.ok ? tr("QR na listu „{0}“: dekódováno {1} – ověřeno jako příjemce", x.sheet, x.url) : tr("QR na listu „{0}“: NEOVĚŘEN – {1}", x.sheet, x.decoded ?? tr("nečitelný"))));
}
