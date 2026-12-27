/**
 * Technické podmínky a kontrolní tabulka samostatného 2D výkresu (vlna 27, hlášení z fronty): výkres překreslený z předlohy
 * nemá model, ke kterému by šlo podmínku připsat, a pět řádků nad razítkem na vyvážení, NDT, měření a protokoly nestačí.
 *  - `podmínky "Vyvážit G2,5;protokol|NDT 100 % ploch;atest" 20,280` – očíslovaná tabulka (podmínka; kontrola)
 *  - `kontrolní-tabulka "Ø20 h6|30 ±0,1;posuvka" 20,150` – rozměr, měřidlo a prázdné sloupce Naměřeno a Vyhovuje; nadpis nese
 *    číslo výkresu a revizi z razítka listu a po změně razítka se obnoví.
 */
import { tr } from "../../i18n";
import { classifyNote, titleDataLabel } from "../../drawing-notes-rules";
import { TECH_INSPECT, TECH_MAX, TECH_TEXT_MAX } from "../../w26vyroba/tech-limits";
import { registerCommand, type CmdCtx, type CmdGen } from "../commands";
import type { NewEntity, Vec2 } from "../model";
import { noteK } from "./cmd-note";
import { parseTable, tableBlock, tableEntities, type TableData } from "./table";
import { captionOf, titleRef } from "./title-link";

/** šířka zalomení textu podmínky [násobek výšky písma] */
const WRAP = 48;

/** řádky zadání → buňky; číslo „1.“ na začátku se odebere (tabulka čísluje sama) */
const cellsOf = (s: string): string[][] =>
  parseTable(s)
    .map((r) => [r[0]?.replace(/^\s*\d{1,2}[.)]\s+/, "").trim() ?? "", r.slice(1).filter(Boolean).join(", ")])
    .filter((r) => r[0]);

/** podmínka je čistý údaj razítka („Kalit 58 HRC“, „ISO 2768-mK“) – na výkresu by byl dvakrát */
export function conditionProblem(text: string): string | null {
  if (text.length > TECH_TEXT_MAX) return tr("podmínka: text má {0} znaků, nejvýš {1} – rozdělte ho na víc podmínek", text.length, TECH_TEXT_MAX);
  const cls = classifyNote(text);
  if (cls?.parts.length && !cls.mixed && !TECH_INSPECT.test(text) && (/\d/.test(text) || text.split(/\s+/).length <= 3)) return tr("„{0}“ platí pro celý výkres a patří do razítka ({1}): upravit-atributy <razítko> …", text, cls.parts.map((p) => titleDataLabel(p.key)).join(", "));
  return null;
}

function* place(c: CmdCtx, data: TableData, done: (id: string) => string): CmdGen {
  const pre = tableEntities(data, c.kctx());
  const at = (q: Vec2, p: Vec2): Vec2 => [p[0] + q[0], p[1] + q[1]];
  const p = yield { k: "point", msg: tr("Klikněte, kam patří levý horní roh tabulky"), preview: (q) => pre.ents.map((e) => (e.type === "line" ? { ...e, a: at(q, e.a), b: at(q, e.b) } : { ...e, p: at(q, (e as { p: Vec2 }).p) }) as NewEntity) };
  if (p.k !== "point") return;
  const b = tableBlock(c.tx.model, data);
  c.tx.setModel((m) => ({ ...m, blocks: [...(m.blocks ?? []), b] }));
  c.log(done(c.tx.add({ type: "insert", block: b.name, p: p.p, sx: 1, sy: 1, rot: 0 } as NewEntity)));
}

registerCommand({
  id: "CONDTABLE",
  names: { cs: ["podmínky"], en: ["conditions"], de: ["vorschriften"] },
  group: "annotate",
  desc: () => tr("očíslovaná tabulka technických podmínek 2D výkresu (vyvážení, NDT, měření, protokoly); do limitu poznámek se nepočítá"),
  usage: () => tr("podmínky \"Vyvážit G2,5;protokol o vyvážení|NDT 100 % ploch;atest\" 20,280"),
  run: function* (c): CmdGen {
    const t = yield { k: "text", msg: tr("Podmínky oddělené svislou čárou |, za středníkem způsob kontroly") };
    if (t.k !== "text") return;
    const rows = cellsOf(t.s);
    if (!rows.length) return c.reject(tr("tabulka je prázdná"));
    if (rows.length > TECH_MAX) return c.reject(tr("podmínky: nejvýš {0}", TECH_MAX));
    const bad = rows.map((r) => conditionProblem(r[0])).find(Boolean);
    if (bad) return c.reject(bad);
    const chk = rows.some((r) => r[1]);
    const data: TableData = { rows: [[tr("Č."), tr("Technické podmínky"), ...(chk ? [tr("Kontrola")] : [])], ...rows.map((r, i) => [String(i + 1), r[0], ...(chk ? [r[1] || "–"] : [])])], h: noteK(c.tx.model).h, head: true, kind: "conditions", wrap: WRAP };
    yield* place(c, data, (id) => tr("✓ technické podmínky: {0}, {1}", rows.length, id));
  },
});
registerCommand({
  id: "CHECKTABLE",
  names: { cs: ["kontrolní-tabulka"], en: ["inspection-table"], de: ["prüftabelle", "prueftabelle"] },
  group: "annotate",
  desc: () => tr("tabulka kontrolních měr s prázdnými sloupci Naměřeno a Vyhovuje; nadpis nese číslo výkresu a revizi z razítka"),
  usage: () => tr("kontrolní-tabulka \"Ø20 h6;mikrometr|30 ±0,1;posuvné měřítko\" 20,150"),
  run: function* (c): CmdGen {
    const t = yield { k: "text", msg: tr("Kontrolní míry oddělené svislou čárou |, za středníkem měřidlo") };
    if (t.k !== "text") return;
    const rows = cellsOf(t.s);
    if (!rows.length) return c.reject(tr("tabulka je prázdná"));
    const gauge = rows.some((r) => r[1]);
    const data: TableData = {
      rows: [[tr("Č."), tr("Rozměr"), ...(gauge ? [tr("Měřidlo")] : []), tr("Naměřeno"), tr("Vyhovuje")], ...rows.map((r, i) => [String(i + 1), r[0], ...(gauge ? [r[1] || "–"] : []), "", ""])],
      h: noteK(c.tx.model).h,
      head: true,
      kind: "inspection",
      caption: captionOf(c.tx.model, c.session.space),
      wrap: WRAP,
    };
    yield* place(c, data, (id) => tr("✓ kontrolní tabulka: {0} měr, {1}{2}", rows.length, id, titleRef(c.tx.model, c.session.space) ? "" : tr(" – číslo výkresu a revize se doplní, až je bude mít razítko listu")));
  },
});
