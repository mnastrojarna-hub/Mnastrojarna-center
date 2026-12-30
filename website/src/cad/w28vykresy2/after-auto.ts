/**
 * MO28-64: rada hodnocení listu, který právě vytvořil `výkres auto`, nesmí znít „výkres auto“ – totéž znovu dá tentýž list.
 * Místo toho řekne, co přesně udělat: který rozměr zvětšit do detailu (střed, poloměr, měřítko), kterou kótu o kolik posunout.
 * Posuny jsou vyzkoušené stejnou kontrolou jako hodnocení. Co příkazem opravit nejde, to se přizná a patří do hlášení.
 */
import { nextDetailLabel, scaleLabel, STANDARD_SCALES, withAnnotations, type DrawingOptions, type DrawingResult } from "../drawing";
import { patchAnn, shortId, viewToAgent } from "../drawing-marks";
import { tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc, Vec2 } from "../types";
import { overlapsAll, tightAtFrame } from "../w26vykres/frame-gap";
import { collisions } from "../w26vykres/collisions";
import { TIGHT_MM } from "../w26vykres/details";
import type { Score, ScoreLoss } from "../w26vykres/score";
import { quiet } from "../w28hlaseni/quiet";

type Lin = Extract<DrawingAnnotation, { type: "dim"; a: Vec2; b: Vec2; kind: "aligned" | "horizontal" | "vertical" }>;
export type AfterCtx = { res: DrawingResult; anns: readonly DrawingAnnotation[]; o: Partial<DrawingOptions>; /** název pohledu pro příkaz */ view: (key: string) => string };

const n2 = (x: number) => String(Math.round(x * 100) / 100);
const same = (fix: string) => /^výkres auto( A\d)?$/.test(fix);

/** nahuštěná kóta: detail v místě kóty, kóta v něm a smazání té v pohledu */
function detailFix(c: AfterCtx): string | null {
  const l = c.anns
    .flatMap((a, i): { a: Lin; i: number; s: number; L: number; k: 0 | 1 }[] => {
      if (a.type !== "dim" || (a.kind !== "horizontal" && a.kind !== "vertical") || a.prefix?.includes("Ø") || (a as { ord?: boolean }).ord) return [];
      const v = c.res.views.find((q) => q.key === a.view);
      const k = a.kind === "horizontal" ? 0 : 1;
      const L = Math.abs((a as Lin).a[k] - (a as Lin).b[k]);
      return v && L > 1e-3 && L * v.s < TIGHT_MM ? [{ a: a as Lin, i, s: v.s, L, k }] : [];
    })
    .sort((p, q) => p.L * p.s - q.L * q.s)[0];
  if (!l) return null;
  const { a, i, s, L, k } = l;
  const scale = [...STANDARD_SCALES].reverse().find((q) => q >= 2 * s - 1e-9 && L * q >= 2 * TIGHT_MM) ?? null;
  const r = Math.max(1.6 * L, Math.hypot(a.a[0] - a.b[0], a.a[1] - a.b[1]) * 0.6);
  if (!scale || 2 * r * scale > 160) return tr("hrany kóty {0} leží daleko od sebe, detail je najednou neukáže – vnější šipky jsou podle ISO 129-1 v pořádku, nic neměňte", shortId(i, c.anns));
  const at = viewToAgent([(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2]);
  const [p, q] = [viewToAgent(a.a), viewToAgent(a.b)];
  const lab = nextDetailLabel(c.o);
  return [
    `výkres detail ${c.view(a.view)} v ${n2(at[0])} ${n2(at[1])} poloměr ${n2(r)} měřítko ${scaleLabel(scale)}`,
    `výkres kóta ${k ? "svisle" : "vodorovně"} pohled detail ${lab} ${n2(p[0])} ${n2(p[1])} ${n2(q[0])} ${n2(q[1])}`,
    `výkres smazat ${shortId(i, c.anns)}`,
  ].join(" · ");
}

/** kóta u rámu: odsazení, které ji od rámu vrátí a nepřidá překryv */
function frameFix(c: AfterCtx): string | null {
  const full = withAnnotations(c.res, [...c.anns]);
  const n = overlapsAll(full);
  const near = tightAtFrame(full);
  for (const u of near) {
    const i = c.anns.findIndex((a) => u.endsWith(`:${a.id}`));
    const a = c.anns[i];
    if (!a || a.type !== "dim") continue;
    for (const offset of [6, 8, 10, 13, 16, 20, 25, 30]) {
      const next = quietly(() => patchAnn(a, { offset }));
      if (!next) break;
      const r = withAnnotations(c.res, c.anns.map((x, j) => (j === i ? next : x)));
      if (tightAtFrame(r).length < near.length && overlapsAll(r) <= n) return tr("výkres upravit {0} odsazení={1}", shortId(i, c.anns), String(offset));
    }
  }
  return null;
}
const quietly = <T,>(f: () => T): T | null => {
  try {
    return f();
  } catch (e) {
    return quiet(e, "after-auto.patch", null);
  }
};

/** nejvýš dvě kolize s vyzkoušeným posunem, jinak čím listu ulevit */
function overlapFix(c: AfterCtx): string | null {
  const l = collisions(c.res, c.anns, c.anns, 4);
  const ok = l.filter((x) => x.fix).slice(0, 1);
  if (ok.length) return ok.map((x) => tr("{0} (zbude překryvů {1})", x.fix!.cmd, x.fix!.after)).join(" · ");
  const ids = [...new Set(l.flatMap((x) => x.ids))].slice(0, 4);
  return ids.length ? tr("přesuňte {0} (výkres upravit {1} odsazení=…), nebo jednu z nich dejte do jiného pohledu", ids.join(", "), ids[0]) : null;
}

/** ztráty listu po `výkres auto`: tentýž příkaz se neradí */
export function afterAuto(s: Score, c: AfterCtx): Score {
  const say = (l: ScoreLoss): string => {
    const f = l.tag === "frame" ? frameFix(c) : l.tag === "overlap" ? overlapFix(c) : l.tag === "tight" ? detailFix(c) : null;
    return f ?? tr("výkres auto už to líp neumí – upravte ručně, nebo nahlaste: nahlásit \"{0}\"", l.text.replace(/"/g, "'").slice(0, 80));
  };
  return { ...s, losses: s.losses.map((l) => (same(l.fix) ? { ...l, fix: say(l) } : l)) };
}

/** otisky listů, jak je `výkres auto` v tomto běhu zanechal (hodnocení beze změny listu radí stejně jako hned po něm) */
const left = new Map<string, string>();
export function autoMade(doc: Pick<CadDoc, "features" | "components">, s: DrawingDoc, now: boolean): boolean {
  const t = JSON.stringify([doc.features, doc.components, s.options, s.annotations, s.meta]);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  const k = `${t.length}:${h}`;
  if (now) left.set(s.id, k);
  return left.get(s.id) === k;
}
