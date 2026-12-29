/**
 * Vlna 26, N21-01: `předloha pohled 1.2 = přední | řez XZ [Y=-7 | odsazení 7] | řez A-A | detail horní [2:1] | nic | auto`
 * (EN reference view 1.2 = section A-A, DE vorlage ansicht 1.2 = schnitt A-A).
 */
import { tr } from "../i18n";
import { SKETCH_NORMAL_SIGN } from "../drawing-section";
import type { RefCmd, ModelViewKey } from "../reference/parse";
import type { PlaneName } from "../types";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const num = (s: string | undefined) => {
  const v = parseFloat(String(s ?? "").replace(",", "."));
  return Number.isFinite(v) ? v : undefined;
};

export function parseAssign(refView: string, w: string[], viewOf: (x: string) => ModelViewKey | undefined): RefCmd {
  const c: Extract<RefCmd, { kind: "assign" }> = { kind: "assign", refView, to: {} };
  const help = () => tr("předloha pohled {0} = přední | horní | … | řez XZ [Y=N] | řez A-A | detail přední [2:1] | nic | auto", refView);
  const list = w.flatMap((x) => (x.length > 1 && x.startsWith("=") ? [x.slice(1)] : [x])).filter((x) => x !== "=");
  if (!list.length) throw new Error(help());
  for (let i = 0; i < list.length; i++) {
    const x = fold(list[i]);
    const v = viewOf(list[i]);
    const m = /^(\d+(?:[.,]\d+)?):(\d+(?:[.,]\d+)?)$/.exec(x);
    const ax = /^([xyz])=(-?\d+(?:[.,]\d+)?)$/.exec(x.replace(/\u2212/g, "-"));
    if (/^(rez|section|schnitt)$/.test(x)) c.to.section = c.to.section ?? {};
    else if (/^(detail|vyrez|einzelheit|ausschnitt)$/.test(x)) c.to.detail = true;
    else if (/^(nic|none|nichts|keine)$/.test(x)) c.to.none = true;
    else if (/^(auto|zrusit)$/.test(x)) c.auto = true;
    else if (/^(pohled|view|ansicht|meritko|scale|massstab|z|from|aus)$/.test(x)) continue;
    else if (v) c.to.view = v;
    else if (m && num(m[2])! > 0 && num(m[1])! > 0) c.to.scale = num(m[1])! / num(m[2])!;
    else if (/^(xy|xz|yz)$/.test(x)) c.to.section = { ...c.to.section, plane: x.toUpperCase() as PlaneName };
    else if (ax) {
      const plane = { z: "XY", y: "XZ", x: "YZ" }[ax[1] as "x" | "y" | "z"] as PlaneName;
      if (c.to.section?.plane && c.to.section.plane !== plane) throw new Error(help());
      c.to.section = { plane, coord: num(ax[2])! };
    } else if (/^(odsazeni|offset|abstand|versatz)$/.test(x) && c.to.section?.plane && num(list[i + 1]) !== undefined) {
      c.to.section = { ...c.to.section, coord: SKETCH_NORMAL_SIGN[c.to.section.plane] * num(list[++i])! };
    } else if (/^([a-z])\s*[-\u2013\u2014]\s*\1$/.test(x) && c.to.section) c.docSection = list[i].toUpperCase();
    else throw new Error(tr("předloha pohled: neznámé „{0}“ – {1}", list[i], help()));
  }
  if (!c.auto && !c.to.none && !c.to.view && !c.to.section && !c.to.detail) throw new Error(help());
  if (c.to.view && c.to.section) throw new Error(help());
  return c;
}
