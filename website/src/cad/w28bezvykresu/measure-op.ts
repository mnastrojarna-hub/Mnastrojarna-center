/** `měřicí protokol …` a `naměřeno …` (BD28-10): výpis znaků, zápis hodnot, PDF a CSV. */
import type { FaceLite } from "../agent";
import { plainName } from "../engine/files";
import { say, type OpCtx } from "../engine/ops/util";
import { modelRev } from "../engine/result-key";
import { tr } from "../i18n";
import { textWidth } from "../title-block";
import type { CadDoc } from "../types";
import { charsOf, limitsText, nM, passes, PIECES_MAX, valText, verdictOf, withValues, type Char, type Verdict } from "./measure";
import { BAD_COLOR, measFresh, OK_COLOR, piecesOf, type MeasDoc } from "./measured";
import { fit, M, pageKit, W, type Page } from "./page-kit";
import type { MbdCmd } from "./parse";

type Cmd = Extract<MbdCmd, { op: "measure" }>;

export const verdictText = (v: Verdict): string =>
  v.bad.length ? tr("NEVYHOVUJE – znaky {0}", v.bad.map((c) => c.no).join(", ")) : v.open.length ? tr("nezměřeno {0} z {1}", v.open.length, v.ok + v.open.length) : tr("VYHOVUJE");
const cells = (m: MeasDoc | undefined, c: Char, n: number) => Array.from({ length: n }, (_, k) => m?.vals[c.id]?.[k] ?? null);
const head = (c: Char) => `${c.what}${limitsText(c) && ` [${limitsText(c)}${c.unit && ` ${c.unit}`}]`}`;

export async function measureOp(cmd: Cmd, ctx: OpCtx, doc: CadDoc, faces: readonly FaceLite[]): Promise<CadDoc> {
  const chars = charsOf(doc, faces);
  if (!chars.length) throw new Error(tr("měřicí protokol: díl nemá žádný znak k měření – nejdřív zadejte tolerance (tolerance plocha F7 H7)"));
  const m = measFresh(doc) ? doc.mbd!.measured! : undefined;
  const old = !m && !!doc.mbd?.measured;
  const n = piecesOf(m);
  switch (cmd.act) {
    case "list": {
      say(ctx, tr("Znaky k měření ({0}):", chars.length));
      for (const c of chars) {
        const v = cells(m, c, n).map((x) => (x === null ? "—" : `${valText(x)} ${passes(c, x) ? "✓" : "✗"}`));
        say(ctx, `  ${c.no}. ${head(c)} (${c.faces.map((f) => `F${f + 1}`).join(", ")})${v.length ? `: ${v.join(" · ")}` : ""}`);
      }
      for (let k = 0; k < n; k++) say(ctx, `  ${tr("kus {0}", k + 1)}: ${verdictText(verdictOf(chars, m, k))}`);
      if (old) say(ctx, oldText(doc));
      return doc;
    }
    case "add": {
      if (cmd.piece > PIECES_MAX) throw new Error(tr("naměřeno: nejvíc {0} kusů v jednom dílu", PIECES_MAX));
      const lines: string[] = [];
      const set = cmd.vals.map(({ no, v }) => {
        const c = chars.find((x) => x.no === no);
        if (!c) throw new Error(tr("naměřeno: znak {0} není – znaky: {1}", no, chars.map((x) => x.no).join(", ")));
        if (c.go && typeof v === "number") throw new Error(tr("naměřeno {0}: {1} se zapisuje jako ok nebo nok", no, c.what));
        if (!c.go && typeof v === "boolean") throw new Error(tr("naměřeno {0}: {1} potřebuje číslo, ne ok/nok", no, c.what));
        if (typeof v === "number" && c.lo === 0 && !c.dev && v < 0) throw new Error(tr("naměřeno {0}: {1} nemůže být záporné", no, c.what));
        const far = typeof v === "number" && c.unit === "mm" && !c.dev && c.lo! > 0 && Math.abs(v - (c.lo! + c.hi!) / 2) > 0.2 * c.hi!;
        lines.push(v === null ? tr("✓ {0}. {1}: hodnota smazána", no, c.what) : `${passes(c, v) ? "✓" : "→"} ${no}. ${head(c)}: ${valText(v)} – ${passes(c, v) ? tr("vyhovuje") : tr("nevyhovuje")}${far ? tr(" (hodnota je daleko od rozměru, zkontrolujte zápis)") : ""}`);
        return { id: c.id, piece: cmd.piece - 1, v };
      });
      const next = withValues(doc, chars, set, true);
      if (old) say(ctx, tr("→ měření staršího tvaru je smazané, začíná nové"));
      say(ctx, ...lines, tr("kus {0}: {1}", cmd.piece, verdictText(verdictOf(chars, next.mbd?.measured, cmd.piece - 1))));
      return next;
    }
    case "show": {
      if (!doc.mbd?.measured) throw new Error(tr("měřicí protokol barvy: zatím není nic naměřeno"));
      if (!m) throw new Error(oldText(doc).trim());
      say(ctx, cmd.on ? tr("✓ 3D ukazuje výsledek měření: zelená vyhovuje, červená nevyhovuje") : tr("✓ 3D ukazuje zase barvy dílu"));
      return withValues(doc, chars, [], cmd.on);
    }
    case "clear": {
      if (!doc.mbd?.measured) throw new Error(tr("měřicí protokol: není co mazat"));
      const { measured: _m, ...rest } = doc.mbd;
      void _m;
      say(ctx, tr("✓ naměřené hodnoty smazány"));
      const next: CadDoc = { ...doc, mbd: rest };
      if (!Object.keys(rest).length) delete next.mbd;
      return next;
    }
    case "csv": {
      if (old) throw new Error(oldText(doc).trim());
      const data = new TextEncoder().encode(`﻿${csvOf(chars, m)}`);
      const f = await ctx.host.files.write({ name: `${plainName(`${doc.name}_${tr("mereni")}`)}.csv`, mime: "text/csv", data, doc: doc.name, format: "csv" });
      say(ctx, tr("✓ Měřicí protokol CSV: {0} · znaků {1} · kusů {2}", f.name, chars.length, n));
      return doc;
    }
    case "pdf": {
      if (old) throw new Error(oldText(doc).trim());
      const { writePages } = await import("./package");
      const pages = await reportPages(doc, chars, m);
      const f = await writePages(ctx, doc, pages, tr("Měřicí protokol – {0}", doc.name), tr("mereni"));
      say(ctx, n ? tr("✓ Měřicí protokol PDF: {0} · znaků {1} · kusů {2}", f.name, chars.length, n) : tr("✓ Prázdný měřicí protokol k vyplnění: {0} · znaků {1}", f.name, chars.length));
      return doc;
    }
  }
}
const oldText = (doc: CadDoc) => tr("  naměřené hodnoty patří ke starší revizi {0} – díl změnil tvar, změřte ho znovu", doc.mbd!.measured!.rev);

/** středník a desetinná čárka = tabulka se otevře rovnou v Excelu */
export function csvOf(chars: readonly Char[], m: MeasDoc | undefined): string {
  const n = Math.max(1, piecesOf(m));
  const q = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = [
    [tr("číslo"), tr("znak"), tr("dolní mez"), tr("horní mez"), tr("jednotka"), tr("plochy"), ...Array.from({ length: n }, (_, k) => tr("kus {0}", k + 1)), tr("výsledek")],
    ...chars.map((c) => {
      const v = cells(m, c, n);
      const res = v.some((x) => x !== null && !passes(c, x)) ? tr("nevyhovuje") : v.every((x) => x !== null) ? tr("vyhovuje") : "";
      return [c.no, c.what, c.lo === undefined ? "" : nM(c.lo), c.hi === undefined ? "" : nM(c.hi), c.unit, c.faces.map((f) => `F${f + 1}`).join(" "), ...v.map(valText), res];
    }),
  ];
  return rows.map((r) => r.map(q).join(";")).join("\r\n") + "\r\n";
}

/** listy protokolu: po pěti kusech vedle sebe; bez hodnot prázdná políčka k vyplnění */
export async function reportPages(doc: CadDoc, chars: readonly Char[], m: MeasDoc | undefined): Promise<Page[]> {
  const kit = pageKit(doc.name, tr("Měřicí protokol"));
  const { text, line, box, image, need, swatch, pages } = kit;
  const n = piecesOf(m);
  const total = Math.max(1, n);
  const info: [string, string][] = [
    ...(doc.props?.number ? [[tr("Číslo dílu"), doc.props.number] as [string, string]] : []),
    ...(doc.props?.revision ? [[tr("Revize"), doc.props.revision] as [string, string]] : []),
    [tr("Revize modelu"), modelRev(doc)],
    [tr("Materiál"), doc.materialName ?? doc.material ?? "—"],
  ];
  for (const [k, v] of info) {
    text(k, M, kit.y + 2, 3);
    text(fit(v, 3.2, 120, true), M + 38, kit.y + 2, 3.2, { bold: true });
    kit.y += 5;
  }
  kit.y += 2;
  const PER = 5;
  const CW = 17;
  const X0 = W - M - PER * CW;
  const colors = { ok: await swatch(OK_COLOR), bad: await swatch(BAD_COLOR) };
  for (let from = 0; from < total; from += PER) {
    const cols = Array.from({ length: n ? Math.min(PER, total - from) : PER }, (_, k) => from + k);
    const top = () => {
      text(tr("číslo"), M, kit.y + 3, 2.5);
      text(tr("znak"), M + 12, kit.y + 3, 2.5);
      text(tr("meze"), M + 62, kit.y + 3, 2.5);
      for (const [i, k] of cols.entries()) text(n ? tr("kus {0}", k + 1) : `${tr("kus")} …`, X0 + i * CW + CW / 2, kit.y + 3, 2.5, { anchor: "middle" });
      line([M, kit.y + 4.2], [W - M, kit.y + 4.2], 0.3);
      kit.y += 4.6;
    };
    need(20);
    top();
    for (const c of chars) {
      const page = pages.length;
      need(6.4);
      if (pages.length > page) top();
      text(c.no, M, kit.y + 4, 3, { bold: true });
      text(fit(c.what, 2.9, 48), M + 12, kit.y + 4, 2.9);
      text(fit(`${limitsText(c)}${c.unit && limitsText(c) ? ` ${c.unit}` : ""}` || "—", 2.6, X0 - M - 64), M + 62, kit.y + 4, 2.6);
      for (const [i, k] of cols.entries()) {
        const v = m?.vals[c.id]?.[k] ?? null;
        const x = X0 + i * CW;
        box(x, kit.y + 0.4, CW, 5.4);
        if (v === null) continue;
        const good = passes(c, v);
        image(good ? colors.ok : colors.bad, x + 0.8, kit.y + 1.4, 1.6, 3.4);
        text(fit(valText(v), 2.8, CW - 3.4, !good), x + CW - 0.9, kit.y + 4, 2.8, { anchor: "end", ...(good ? {} : { bold: true }) });
      }
      kit.y += 5.8;
    }
    if (n) {
      need(8);
      for (const [i, k] of cols.entries()) {
        const r = verdictOf(chars, m, k);
        const s = r.bad.length ? tr("NE") : r.open.length ? "…" : "OK";
        text(s, X0 + i * CW + CW / 2, kit.y + 4, 3.2, { anchor: "middle", bold: true });
      }
      text(tr("výsledek kusu"), M + 12, kit.y + 4, 3, { bold: true });
      kit.y += 9;
    }
  }
  const bad = Array.from({ length: n }, (_, k) => ({ k, r: verdictOf(chars, m, k) })).filter((x) => x.r.bad.length || x.r.open.length);
  if (n) {
    need(10);
    text(bad.length ? tr("Nevyhovuje nebo není doměřeno: {0} z {1} kusů", bad.length, n) : tr("Všechny kusy vyhovují ({0})", n), M, kit.y + 4, 3.6, { bold: true });
    kit.y += 7;
    for (const x of bad.slice(0, 30)) {
      need(5);
      text(fit(`${tr("kus {0}", x.k + 1)}: ${verdictText(x.r)}`, 2.9, W - 2 * M), M, kit.y + 3, 2.9);
      kit.y += 4.6;
    }
  }
  if (chars.some((c) => c.dev)) {
    need(6);
    text(tr("Odchylka od modelu: naměřená vzdálenost plochy minus vzdálenost v modelu."), M, kit.y + 3, 2.6);
    kit.y += 5;
  }
  need(16);
  kit.y += 9;
  for (const [i, s] of [tr("Měřil"), tr("Datum"), tr("Podpis")].entries()) {
    const x = M + i * 62;
    text(s, x, kit.y, 3);
    line([x + textWidth(s, 3) + 2, kit.y + 0.5], [x + 56, kit.y + 0.5], 0.2);
  }
  for (const p of pages) p.texts.push({ s: tr("Čísla znaků odpovídají legendě modelu bez výkresu."), x: M, y: 287, size: 2.7 });
  return pages;
}
