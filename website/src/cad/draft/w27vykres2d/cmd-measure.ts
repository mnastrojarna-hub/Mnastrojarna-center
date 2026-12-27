/** Příkaz ZMĚŘIT (DD27-04): jedno klepnutí na objekt nebo dva body, měří dokola; volby Úhel a Plocha. */
import { tr } from "../../i18n";
import { kw, registerCommand, type CmdCtx, type CmdGen } from "../commands";
import { entityCurves } from "../kinds";
import { spaceEntities, type DraftEntity, type Vec2 } from "../model";
import { measureArea, measureEntity, measureLines, measurePointEntity, measurePoints, nearestCurve, type Measurement } from "./measure";

const ANGLE = kw("angle", "Úhel", "Angle", "Winkel");
const AREA = kw("area", "Plocha", "Area", "Fläche");

registerCommand({
  id: "MEASUREGEOM",
  names: { cs: ["změřit", "změř"], en: ["measuregeom", "measure-it"], de: ["nachmessen"] },
  alias: ["MEA"],
  group: "inquiry",
  readonly: true,
  desc: () => tr("změří čáru, kružnici, oblouk, kótu, dva body, kolmou vzdálenost, rozteč čar, úhel nebo plochu"),
  usage: () => tr("změřit e3 | změřit 0,0 120,0 | změřit úhel e1 e2 | změřit plocha 50,20"),
  run: function* (c: CmdCtx): CmdGen {
    const all: Measurement[] = [];
    const list = () => spaceEntities(c.tx.model, c.session.space) ?? c.tx.model.entities;
    const can = (e: DraftEntity) => e.type === "dimension" || entityCurves(e, c.kctx()).length > 0;
    const emit = (m: Measurement | null, why: string) => {
      if (!m) return c.reject(why);
      all.push(m);
      c.out("measurements", all);
      c.out("measurement", m);
      c.log(`✓ ${m.label}: ${m.text}${m.rows.map(([k, v]) => ` · ${k} ${v}`).join("")}`);
      if (m.warn) c.log(`⚠ ${m.warn}`);
      c.ui?.measured?.(m);
    };
    const line = (id: string, p: Vec2) => {
      const x = nearestCurve(c.tx.get(id)!, p, c.kctx());
      return x?.k === "line" ? { id, a: x.a, b: x.b, p } : null;
    };
    let mode: "any" | "angle" | "area" = "any";
    let prev: ReturnType<typeof line> = null;
    for (;;) {
      if (mode === "area") {
        const i = yield { k: "point", msg: tr("Klikněte dovnitř plochy, kterou chcete změřit"), none: true, kw: [ANGLE] };
        if (i.k === "kw") mode = "angle";
        else if (i.k !== "point") return;
        else emit(measureArea(c.tx.model, list(), i.p), tr("Místo není uvnitř uzavřeného obrysu – klikněte dovnitř tvaru"));
        continue;
      }
      if (mode === "angle") {
        const isLine = (e: DraftEntity) => entityCurves(e, c.kctx()).some((x) => x.k === "line");
        const a = yield { k: "entity", msg: tr("Úhel: klikněte na první čáru"), none: true, kw: [AREA], filter: isLine };
        if (a.k === "kw") {
          mode = "area";
          continue;
        }
        if (a.k !== "ent") return;
        const b = yield { k: "entity", msg: tr("Úhel: klikněte na druhou čáru"), filter: isLine };
        if (b.k !== "ent") return;
        const [x, y] = [line(a.id, a.p), line(b.id, b.p)];
        emit(x && y ? measureLines(c.tx.model, x, y) : null, tr("Úhel se měří mezi dvěma různými rovnými čarami"));
        continue;
      }
      const i = yield { k: "point", msg: tr("Klikněte na čáru, kružnici nebo na první ze dvou bodů"), none: true, pick: can, kw: [ANGLE, AREA] };
      if (i.k === "kw") {
        mode = i.id as "angle" | "area";
        prev = null;
        continue;
      }
      if (i.k === "ent") {
        const m = measureEntity(c.tx.model, c.tx.get(i.id)!, i.p, c.kctx());
        const l = line(i.id, i.p);
        const two = m && prev && l ? measureLines(c.tx.model, prev, l) : null;
        prev = l;
        // druhá rovnoběžná čára: hlavní údaj je rozteč, délka zůstane pod ní; jinak délka a pod ní úhel k předchozí
        if (m && two?.kind === "gap") emit({ ...two, rows: [[tr("délka čáry"), m.text], ...two.rows] }, "");
        else emit(m && two ? { ...m, rows: [...m.rows, [tr("úhel k předchozí čáře"), two.text]] } : m, tr("tenhle objekt se změřit nedá"));
        continue;
      }
      if (i.k !== "point") return;
      prev = null;
      const a = i.p;
      const j = yield { k: "point", msg: tr("Klikněte na druhý bod nebo na čáru (změří kolmou vzdálenost)"), base: a, pick: can, preview: (q) => [{ type: "line", a, b: q }] };
      if (j.k === "point") emit(measurePoints(c.tx.model, a, j.p), "");
      else if (j.k === "ent") emit(measurePointEntity(c.tx.model, a, c.tx.get(j.id)!, j.p, c.kctx()), tr("tenhle objekt se změřit nedá"));
      else return;
    }
  },
});
