/** `bez výkresu balíček [odkaz]` (BD28-09): STEP s barvami, legenda PDF a s `odkaz` i odkaz do mobilu s QR kódem na legendě. */
import type { FaceLite } from "../agent";
import { qrModuleMm, qrRects } from "../drawing-qr";
import { say, type OpCtx } from "../engine/ops/util";
import { modelRev } from "../engine/result-key";
import { runOf } from "../engine/run-doc";
import { lastShareLink } from "../engine/share-out";
import { plainName } from "../engine/files";
import { tr } from "../i18n";
import { encodeQr } from "../qr";
import { leaflet } from "./leaflet";
import { paintFresh } from "./paint";

export async function packageOp(ctx: OpCtx, faces: readonly FaceLite[], link: boolean, go: (text: string) => Promise<void>): Promise<void> {
  const r = runOf(ctx);
  // legenda i STEP ukazují barvy: bez platného obarvení by se rozcházely s údaji
  if (r.doc.functional?.length && !paintFresh(r.doc)) await go("barvy podle tolerancí");
  const d = r.doc;
  const mesh = (await ctx.host.kernel.build({ ...d, activeBody: undefined })).mesh;
  if (!mesh?.triangles.length) throw new Error(tr("bez výkresu balíček: díl nemá těleso – nejdřív vytvořte tvar"));
  await go("export step");
  let url: string | null = null;
  if (link) {
    const before = lastShareLink()?.url;
    await go("sdílet úložiště");
    url = lastShareLink()?.url ?? null;
    if (!url || url === before) throw new Error(tr("bez výkresu balíček: odkaz nevznikl – legenda s QR kódem se nevytvořila; zkuste bez výkresu balíček (bez odkazu)"));
  }
  const l = await leaflet(d, faces, mesh, `${plainName(d.name)}.step`);
  const p = l.pages[0];
  if (url) {
    const q = encodeQr(url, "M");
    const m = Math.min(0.55, qrModuleMm(q));
    const w = (q.size + 8) * m; // s tichou zónou
    const [x, y] = [198 - w, 23];
    p.polys.push(...(qrRects(q, x, y, m) as typeof p.polys));
    p.texts.push({ s: tr("model do mobilu"), x: x - 3, y: y + 4, size: 2.8, anchor: "end" }, { s: tr("klepnutím na plochu uvidíte toleranci"), x: x - 3, y: y + 8, size: 2.6, anchor: "end" });
  }
  const { drawingsToPdf } = await import("../pdf");
  const title = tr("Legenda modelu bez výkresu – {0}", d.name);
  const blob = await drawingsToPdf(l.pages, title, ctx.host.fonts ? await ctx.host.fonts() : undefined, { subject: tr("revize modelu {0}", modelRev(d)) });
  const data = new Uint8Array(await blob.arrayBuffer());
  // zpětné čtení hotového souboru: každý údaj listu v něm musí být
  const flat = (x: string) => x.replace(/\s+/g, "");
  const { readPdfPages } = await import("../drawing-readback");
  const back = (await readPdfPages(data)).map((x) => flat(x.texts.map((t) => t.s).join("")));
  const lost = l.pages.flatMap((x, i) => x.texts.filter((t) => !back[i]?.includes(flat(t.s))).map((t) => t.s));
  if (lost.length) throw new Error(tr("legenda PDF: v hotovém souboru chybí „{0}“ – soubor se nezapsal", lost.slice(0, 3).join("“, „")));
  const f = await ctx.host.files.write({ name: `${plainName(`${d.name}_${tr("legenda")}`)}.pdf`, mime: "application/pdf", data, doc: d.name, format: "pdf" });
  f.check = { ok: true, text: tr("texty legendy přečteny zpět z PDF: {0}", l.pages.reduce((n, x) => n + x.texts.length, 0)) };
  say(ctx, tr("✓ Legenda PDF: {0} · listů {1} · údajů u ploch {2} · děr {3}", f.name, l.pages.length, l.items, l.holes), ...(l.unseen.length ? [tr("  na obrázcích nejsou vidět pozice: {0} – jsou jen v seznamu", l.unseen.join(", "))] : []));
  if (!link) say(ctx, tr("  odkaz k otevření v mobilu: bez výkresu balíček odkaz (nahraje zašifrovaný model do úložiště odkazů)"));
}
