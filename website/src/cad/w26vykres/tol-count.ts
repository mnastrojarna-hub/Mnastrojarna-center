/** Vlna 26 (N22-05): co kontrola tolerancí opravdu viděla – počty kót místo pouhého „✓“ a vůle u dvojic díra / hřídel. */
import { describeFit, parseFit } from "../drawing-fits";
import type { TolCheckRow, TolDim } from "../drawing-functional";
import { tr } from "../i18n";

export function tolCounts(dims: readonly TolDim[], rows: readonly TolCheckRow[]): string {
  const real = dims.filter((d) => !d.reference);
  const checked = new Set(rows.flatMap((r) => r.dims.filter((d) => !d.reference).map((d) => d.id)));
  return tr("  počty: tolerované kóty na listu {0} · funkční rozměry {1} · převzaté z předlohy {2} · skutečně zkontrolované kóty {3}", real.filter((d) => d.tolerance.trim()).length, rows.filter((r) => r.kind === "functional").length, rows.filter((r) => r.kind === "reference").length, checked.size);
}

/** min / max vůle: kóta s dvojicí „H7/g6“ nebo dvě kóty téhož průměru, jedna s polem díry a druhá s polem hřídele */
export function fitPlayLines(dims: readonly TolDim[], at: (d: TolDim) => string): string[] {
  const fits = dims.filter((d) => d.dia && !d.reference).map((d) => ({ d, code: d.tolerance.replace(/[\s?].*$/, ""), f: parseFit(d.tolerance.replace(/[\s?].*$/, "")) })).filter((x) => x.f);
  const out: string[] = [];
  const done = new Set<string>();
  for (const x of fits) {
    if (x.f!.hole && x.f!.shaft) out.push(`  ${at(x.d)}: ${describeFit(x.d.value, x.code)}`);
    else if (x.f!.hole)
      for (const y of fits) {
        const k = `${x.d.value}|${x.code}/${y.code}`;
        if (!y.f!.shaft || y.f!.hole || Math.abs(y.d.value - x.d.value) > 1e-3 || done.has(k)) continue;
        done.add(k);
        out.push(`  ${at(x.d)} × ${at(y.d)}: ${describeFit(x.d.value, `${x.code}/${y.code}`)}`);
      }
  }
  return out;
}
