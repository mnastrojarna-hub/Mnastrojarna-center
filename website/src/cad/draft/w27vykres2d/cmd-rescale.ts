/**
 * Příkaz OPRAVIT-MĚŘÍTKO (DD27-05): známá míra (kóta, čára, kružnice nebo dva body) → skutečná velikost → přepočet výkresu.
 * V okně jen vybere míru a předá ji oknu s náhledem; textem jde všechno v jednom řádku.
 */
import { tr } from "../../i18n";
import { kw, registerCommand, type CmdCtx, type CmdGen, type Kw } from "../commands";
import { entityCurves } from "../kinds";
import type { DraftEntity, Vec2 } from "../model";
import { shopNumber } from "./measure";
import { factorsFor, guessFromDims, guessScale, refOfEntity, refOfPoints, rescale, type RescaleAxes, type ScaleRef } from "./rescale";

const K = {
  ratio: kw("ratio", "Poměr", "Ratio", "Faktor"),
  auto: kw("auto", "Samo", "Auto", "Automatisch"),
  x: kw("x", "Jen-X", "Only-X", "Nur-X"),
  y: kw("y", "Jen-Y", "Only-Y", "Nur-Y"),
  both: kw("both", "Obě-osy", "Both-axes", "Beide-Achsen"),
  sel: kw("sel", "Jen-vybrané", "Selected-only", "Nur-Auswahl"),
  labels: kw("labels", "Jen-kóty", "Labels-only", "Nur-Bemaßung"),
  texts: kw("texts", "Opravit-texty", "Fix-texts", "Texte-korrigieren"),
  lfac: kw("lfac", "Míra-kóty", "Dim-factor", "Maß-Faktor"),
  base: kw("base", "Od-bodu", "From-point", "Ab-Punkt"),
  window: kw("window", "Okno", "Window", "Fenster"),
};
const quiet = (...k: Kw[]) => k.map((x) => ({ ...x, quiet: true }));

registerCommand({
  id: "SCALEFIX",
  names: { cs: ["opravit-měřítko", "opravit-meritko"], en: ["fixscale"], de: ["massstab-korrigieren"] },
  alias: ["SCF"],
  group: "modify",
  desc: () => tr("opraví měřítko výkresu podle známé míry, i zvlášť v ose X a Y; volby Poměr, Samo (podle čísel kót), Jen-X, Jen-Y, Jen-vybrané, Jen-kóty, Opravit-texty"),
  usage: () => tr("opravit-měřítko e5 120 | opravit-měřítko 0,0 10,0 jen-x 120 | opravit-měřítko poměr 25.4 | opravit-měřítko poměr 2 1 | opravit-měřítko samo"),
  run: function* (c: CmdCtx): CmdGen {
    if (c.session.space !== "model") throw new Error(tr("Měřítko se opravuje v modelu. Přepněte dole z listu na Model."));
    let axes: RescaleAxes = "both";
    let onlySel = false;
    let labels = false;
    let texts = false;
    let window = false;
    let lfac: number | undefined;
    let base: Vec2 | undefined;
    const opt = (id: string) => {
      if (id === "x" || id === "y" || id === "both") axes = id;
      else if (id === "sel") onlySel = true;
      else if (id === "labels") labels = true;
      else if (id === "texts") texts = true;
    };
    const can = (e: DraftEntity) => e.type === "dimension" || entityCurves(e, c.kctx()).some((x) => x.k === "line" || x.k === "arc");
    const apply = (kx: number, ky: number, ref?: ScaleRef) => {
      const ids = onlySel ? [...c.session.sel] : undefined;
      if (ids && !ids.length) throw new Error(tr("Nejdřív vyberte objekty, kterých se měřítko týká"));
      const r = rescale(c.tx.model, { kx, ky, ids, mode: labels ? "labels" : "geometry", fixTexts: texts, lfac: ref?.lfac ?? lfac, base: base ?? (ids ? ref?.a : undefined), ...(ids ? {} : { units: "mm" }) });
      c.tx.setModel(() => r.model);
      c.out("scale", { kx, ky, count: r.count, dims: r.dims, notes: r.notes, changed: r.changed, failed: r.failed });
      const g = kx === ky ? guessScale(kx) : null;
      c.log(kx === ky ? tr("✓ Měřítko opraveno {0}×, objektů {1}", shopNumber(kx, 6), r.count) + (g && g.k !== 1 ? ` (${g.label})` : "") : tr("✓ Měřítko opraveno: osa X {0}×, osa Y {1}×, objektů {2}", shopNumber(kx, 6), shopNumber(ky, 6), r.count));
      for (const n of r.notes) c.log(n);
      for (const d of r.dims.filter((q) => !q.ok).slice(0, 10)) c.log(tr("⚠ kóta {0}: napsáno {1}, ve výkresu {2}", d.id, d.typed ?? "", d.after));
    };
    let ref: ScaleRef | null = null;
    while (!ref) {
      const i = yield { k: "point", msg: tr("Klikněte na kótu nebo čáru, u které znáte skutečnou míru, nebo na první ze dvou bodů"), pick: can, kw: [K.auto, K.ratio, ...quiet(K.x, K.y, K.sel, K.labels, K.texts, K.lfac, K.base, K.window)] };
      if (i.k === "kw" && i.id === "auto") {
        const g = guessFromDims(c.tx.model);
        if (!g) throw new Error(tr("Z čísel kót se chybné měřítko poznat nedá. Klikněte na míru, kterou znáte."));
        c.log(tr("Podle {0} kót: {1}", g.dims, g.label));
        return apply(g.kx, g.ky);
      }
      if (i.k === "kw" && i.id === "ratio") {
        const x = yield { k: "dist", msg: tr("Kolikrát zvětšit (osa X)"), min: 1e-9 };
        if (x.k !== "num") return;
        const y = yield { k: "dist", msg: tr("Osa Y (Enter = stejně)"), def: x.v, min: 1e-9 };
        return apply(x.v, y.k === "num" ? y.v : x.v);
      }
      if (i.k === "kw" && i.id === "lfac") {
        const v = yield { k: "dist", msg: tr("Měřítko délek kóty (DIMLFAC), podle které se opravuje"), min: 1e-9 };
        if (v.k === "num") lfac = v.v;
        continue;
      }
      if (i.k === "kw" && i.id === "base") {
        const p = yield { k: "point", msg: tr("Bod, který zůstane na místě") };
        if (p.k === "point") base = p.p;
        continue;
      }
      if (i.k === "kw") {
        if (i.id === "window") window = true;
        else opt(i.id);
        continue;
      }
      if (i.k === "ent") {
        ref = refOfEntity(c.tx.model, c.tx.get(i.id)!, i.p, c.kctx());
        if (!ref) c.reject(tr("U tohoto objektu se délka určit nedá. Klikněte na kótu, čáru nebo kružnici."));
        continue;
      }
      if (i.k !== "point") return;
      const a = i.p;
      const b = yield { k: "point", msg: tr("Klikněte na druhý bod"), base: a, preview: (p) => [{ type: "line", a, b: p }] };
      if (b.k !== "point") return;
      ref = refOfPoints(a, b.p);
      if (ref.len < 1e-12) {
        ref = null;
        c.reject(tr("Body jsou na stejném místě"));
      }
    }
    if (window && c.ui?.scaleRef) return c.ui.scaleRef(ref);
    const cur = ref.len * (ref.lfac ?? 1);
    for (;;) {
      const v = yield { k: "dist", msg: tr("{0}: jaká je skutečná míra v mm?", ref.label), min: 1e-9, def: +cur.toFixed(6), kw: [K.both, K.x, K.y, K.sel, K.labels, K.texts] };
      if (v.k === "kw") {
        opt(v.id);
        continue;
      }
      if (v.k !== "num") return;
      // „jen kóty“: čáry zůstanou, opravuje se zobrazené číslo; jinak skutečná délka čar
      const r = labels ? { ...ref, len: cur, dx: ref.dx * (ref.lfac ?? 1), dy: ref.dy * (ref.lfac ?? 1) } : ref;
      const f = factorsFor(r, v.v, axes);
      return apply(f.kx, f.ky, ref);
    }
  },
});
