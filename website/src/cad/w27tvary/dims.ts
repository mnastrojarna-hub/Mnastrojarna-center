/** TV27-01: rozměry tvarů, které má nést výkres (kontrola úplnosti kót). Odvozená čísla (přes rohy z klíče) se nevyžadují dvakrát. */
import { tr } from "../i18n";
import { PRISM, TORUS, WEDGE, isPrimExt, polySpec, sizeFromR, torusSpec, wedgeSpec, type Data } from "./solids";
import { noteBug } from "../w28hlaseni/quiet";

const fmt = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
export function primDims(ext: string, d: Data): { kind: "lin" | "dia"; value: number; label: string }[] {
  if (!isPrimExt(ext)) return [];
  try {
    if (ext === WEDGE) {
      const w = wedgeSpec(d);
      return [
        { kind: "lin", value: w.x, label: tr("{0} (délka klínu)", fmt(w.x)) },
        { kind: "lin", value: w.y, label: tr("{0} (šířka klínu)", fmt(w.y)) },
        { kind: "lin", value: w.z, label: tr("{0} (výška klínu)", fmt(w.z)) },
        ...(w.top > 0 ? [{ kind: "lin" as const, value: w.top, label: tr("{0} (délka klínu nahoře)", fmt(w.top)) }] : []),
      ];
    }
    if (ext === TORUS) {
      const t = torusSpec(d);
      return [
        { kind: "dia", value: 2 * (t.R + t.r), label: tr("Ø{0} (vnější průměr prstence)", fmt(2 * (t.R + t.r))) },
        { kind: "dia", value: 2 * t.r, label: tr("Ø{0} (průřez prstence)", fmt(2 * t.r)) },
      ];
    }
    const s = polySpec(ext, d);
    // lichý počet hran nemá dvě protilehlé plochy – měří se délka strany
    const by = s.n % 2 ? ("side" as const) : s.by;
    const v = sizeFromR(s.n, s.R, by);
    const label = by === "flats" ? tr("{0} (přes plochy, {1} hran)", fmt(v), s.n) : by === "corners" ? tr("{0} (přes rohy, {1} hran)", fmt(v), s.n) : tr("{0} (strana, {1} hran)", fmt(v), s.n);
    return [{ kind: "lin", value: v, label }, { kind: "lin", value: s.h, label: ext === PRISM ? tr("{0} (výška hranolu)", fmt(s.h)) : tr("{0} (výška jehlanu)", fmt(s.h)) }];
  } catch (bug0) {
    noteBug(bug0, "dims.primDims");
    return [];
  }
}
