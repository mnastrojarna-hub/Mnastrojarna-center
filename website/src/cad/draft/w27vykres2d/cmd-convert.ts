/** Příkaz OVĚŘIT-PŘEVOD (DD27-09): zapíše výkres do DWG / DXF jen v paměti, přečte ho zpět a řekne, co formát neunese. */
import { tr } from "../../i18n";
import { registerCommand } from "../commands";
import type { Vec2 } from "../model";
import { DXF_VERSIONS, type DraftExportFormat, type DraftExportVersion } from "../io";
import { pickSheet, scaleLabel } from "./sheet";

registerCommand({
  id: "CHECKEXPORT",
  names: { cs: ["ověřit-převod", "overit-prevod"], en: ["checkexport"], de: ["export-prüfen"] },
  group: "output",
  readonly: true,
  desc: () => tr("zkusí převod do DWG nebo DXF ve zvolené verzi, přečte výsledek zpět a vypíše, co by se změnilo (soubor neuloží)"),
  usage: () => tr("ověřit-převod dwg | ověřit-převod dwg R2010 | ověřit-převod dxf R12"),
  async: async (c, a) => {
    const fmt = (a[0] ?? "dwg").toLowerCase() as DraftExportFormat;
    if (fmt !== "dwg" && fmt !== "dxf") throw new Error(tr("Převod umí DWG a DXF"));
    const v = (a.find((x) => /^r\d+$/i.test(x)) ?? "R2018").toUpperCase() as DraftExportVersion;
    if (!DXF_VERSIONS.includes(v)) throw new Error(tr("neznámá verze {0} – R12 (jen DXF), R2000, R2004, R2007, R2010, R2013, R2018", v));
    const { exportChecked } = await import("./convert");
    const r = await exportChecked(c.tx.model, fmt, v, c.ui?.docName?.());
    c.out("check", r.check);
    c.log(r.check.ok ? tr("✓ {0} {1}: po zpětném načtení všechno souhlasí ({2} objektů, {3} vrstev)", fmt.toUpperCase(), v, r.check.entities[1], r.check.layers[1]) : tr("⚠ {0} {1}: rozdíly po zpětném načtení", fmt.toUpperCase(), v));
    for (const l of r.check.lost.slice(0, 12)) c.log(`· ${l}`);
  },
});

registerCommand({
  id: "SHEETPICK",
  names: { cs: ["navrhni-list"], en: ["suggest-sheet"], de: ["blatt-vorschlag"] },
  group: "output",
  readonly: true,
  desc: () => tr("navrhne papír, orientaci a normalizované měřítko, do kterého se výkres vejde"),
  usage: () => tr("navrhni-list | navrhni-list A4"),
  line: (c, a) => {
    const s = pickSheet(c.tx.model, a[0] ? { size: a[0].toUpperCase() } : {});
    c.out("sheet", { ...s, scale: scaleLabel(s.ratio) });
    c.log(tr("✓ list {0} {1}, měřítko {2}", s.size, s.landscape ? tr("na šířku") : tr("na výšku"), scaleLabel(s.ratio)));
  },
});

registerCommand({
  id: "PLOTAREA",
  names: { cs: ["oblast-tisku"], en: ["plot-area"], de: ["druckbereich"] },
  group: "output",
  readonly: true,
  desc: () => tr("vybere dvěma rohy část výkresu pro PDF a vypíše hotový příkaz tisku; v okně otevře náhled PDF"),
  usage: () => tr("oblast-tisku 0,0 120,80"),
  run: function* (c) {
    const a = yield { k: "point", msg: tr("Oblast pro PDF: klikněte na první roh") };
    if (a.k !== "point") return;
    const A = a.p;
    const b = yield { k: "point", msg: tr("Klikněte na protější roh"), base: A, preview: (p) => [{ type: "polyline", closed: true, pts: [A, [p[0], A[1]], p, [A[0], p[1]]] }] };
    if (b.k !== "point") return;
    const w: [Vec2, Vec2] = [A, b.p];
    if (Math.abs(A[0] - b.p[0]) < 1e-9 || Math.abs(A[1] - b.p[1]) < 1e-9) throw new Error(tr("Oblast nemá plochu – vyberte dva protější rohy"));
    const s = pickSheet(c.tx.model, { window: w });
    const line = `tisk okno ${A[0]},${A[1]} ${b.p[0]},${b.p[1]} ${s.size} ${s.landscape ? "na-šířku" : "na-výšku"} měřítko ${scaleLabel(s.ratio).replace(",", ".")}`;
    c.out("area", { window: w, sheet: s, command: line });
    c.log(tr("✓ oblast vybrána, tisk: {0}", line));
    c.ui?.plotArea?.(w);
  },
});
