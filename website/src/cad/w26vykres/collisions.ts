/**
 * Vlna 26 (N19-16): seznam kolizí listu s id OBOU objektů (a1…aN jako ve `výkres upravit`) a s ověřeným návrhem přesunu.
 * Návrh se počítá stejnou úpravou (`patchAnn`) a stejnou kontrolou (`fullOverlaps`) jako příkaz, takže provedená rada
 * překryvů opravdu ubere; kóta, kterou přesunout nejde, je vypsaná bez příkazu.
 */
import { withAnnotations, type DrawingResult } from "../drawing";
import { patchAnn } from "../drawing-marks";
import type { OverlapHit } from "../drawing-overlaps";
import { fullOverlaps } from "./frame-gap";
import { textBox } from "../drawing-symbols";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2 } from "../types";
import { annRef } from "../w25e/ann-ids";
import { noteBug } from "../w28hlaseni/quiet";

export type Collision = { /** id kót / popisů na místě kolize (a1…), nejvýš dva */ ids: string[]; what: string; /** ověřený příkaz a počet překryvů po něm */ fix?: { /** posunutá poznámka */ ann: DrawingAnnotation; cmd: string; after: number } };

const SHIFTS: Vec2[] = [];
for (let r = 4; r <= 32; r += 4) for (let k = 0; k < 8; k++) SHIFTS.push([Math.round(r * Math.cos((k * Math.PI) / 4)), Math.round(r * Math.sin((k * Math.PI) / 4))]);

/** poznámky, jejichž text nebo čára leží v místě kolize; napřed ty s textem */
function owners(out: DrawingResult, h: OverlapHit): string[] {
  const [x0, y0, x1, y1] = [h.at[0] + 0.1, h.at[1] + 0.1, h.at[2] - 0.1, h.at[3] - 0.1];
  const id = (u: string | undefined) => /^(?:dim|callout|roughness|gdt|datum|note|text):(.+)$/.exec(u ?? "")?.[1];
  const txt = out.texts.flatMap((t) => {
    const b = textBox(t);
    const i = id(t.u);
    return i && b.x0 < x1 && x0 < b.x1 && b.y0 < y1 && y0 < b.y1 ? [{ i, named: h.what.includes(`„${t.s}“`) }] : [];
  }).sort((a, b) => Number(b.named) - Number(a.named));
  const line = out.polys.flatMap((p) => {
    const i = id(p.u);
    return i && p.pts.some((q, k) => k > 0 && Math.min(q[0], p.pts[k - 1][0]) < x1 && Math.max(q[0], p.pts[k - 1][0]) > x0 && Math.min(q[1], p.pts[k - 1][1]) < y1 && Math.max(q[1], p.pts[k - 1][1]) > y0) ? [i] : [];
  });
  return [...new Set([...txt.map((t) => t.i), ...line])];
}

/** kolize listu; `res` = list bez poznámek, `anns` = poznámky se sloučenými Chytrými kótami, `stored` = poznámky uložené v dokumentu */
export function collisions(res: DrawingResult, anns: readonly DrawingAnnotation[], stored: readonly DrawingAnnotation[] = anns, limit = 4): Collision[] {
  const out = withAnnotations(res, [...anns]);
  const ov = fullOverlaps(out);
  const ref = (id: string) => {
    const i = stored.findIndex((a) => a.id === id);
    return i < 0 ? null : annRef(stored as DrawingAnnotation[], i);
  };
  const seen = new Set<string>();
  const list: Collision[] = [];
  for (const h of ov.hits) {
    if (list.length >= limit) break;
    const own = owners(out, h).filter((id) => ref(id)).slice(0, 2);
    const ids = own.map((id) => ref(id)!);
    const key = ids.join(" ") || h.what;
    if (seen.has(key)) continue;
    seen.add(key);
    let fix: Collision["fix"];
    for (const id of own) {
      const a = anns.find((x) => x.id === id)!;
      const s = res.views.find((v) => v.key === a.view)?.s ?? 1;
      const tries = a.type === "dim"
        ? Array.from({ length: 14 }, (_, k) => 6 + 2 * k).filter((v) => v !== Math.round(Math.abs(a.offset))).sort((x, y) => Math.abs(x - Math.abs(a.offset)) - Math.abs(y - Math.abs(a.offset))).map((offset) => ({ p: { offset }, say: tr("výkres upravit {0} odsazení={1}", ref(id)!, String(offset)) }))
        : SHIFTS.map((shift) => ({ p: { shift }, say: tr('výkres upravit {0} posun="{1} {2}"', ref(id)!, String(shift[0]), String(shift[1])) }));
      for (const t of tries) {
        let next: DrawingAnnotation;
        try {
          next = patchAnn(a, t.p, s);
        } catch (bug0) {
          noteBug(bug0, "collisions.collisions");
          break;
        }
        const after = fullOverlaps(withAnnotations(res, anns.map((x) => (x === a ? next : x)))).total;
        if (after < ov.total && (!fix || after < fix.after)) fix = { ann: next, cmd: t.say, after };
        if (fix && fix.after <= ov.total - 1 && fix.after === 0) break;
      }
      if (fix) break;
    }
    list.push({ ids, what: h.what.replace(/(\S+)(?=$| × )/g, (m) => ref(m) ?? m), ...(fix ? { fix } : {}) });
  }
  return list;
}

/** doplněk hlášení ⚠ drawing.overlap */
export function collisionNote(list: readonly Collision[]): string {
  const l = list.filter((c) => c.ids.length);
  if (!l.length) return "";
  return tr("kolize: {0}", l.map((c) => `${c.ids.join(" × ")} ${c.what.startsWith("„") || !c.what ? "" : "("}${c.what}${c.what.startsWith("„") || !c.what ? "" : ")"} → ${c.fix ? tr("{0} (zbude překryvů {1})", c.fix.cmd, c.fix.after) : tr("samostatný přesun nepomůže – výkres auto")}`).join(" · "));
}
