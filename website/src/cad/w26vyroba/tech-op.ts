/**
 * Provedení příkazů technických podmínek (vlna 26, N19-19a; rozbor tech-parse.ts, kresba tech-table.ts). Podmínka se do limitu
 * pěti řádků nad razítkem ani místních popisů nepočítá – má vlastní tabulku. Údaj celého dílu, který má pole v razítku
 * (materiál, tvrdost, všeobecné tolerance), sem nepatří: byl by na výkresu dvakrát.
 */
import { classifyNote, titleDataLabel, titleHint } from "../drawing-notes-rules";
import { acceptLine, sheetTail } from "../engine/accept";
import { scopedError } from "../engine/codes";
import { say, type OpCtx } from "../engine/ops/util";
import { modelRev } from "../engine/result-key";
import { runOf } from "../engine/run-doc";
import { tr } from "../i18n";
import type { CadDoc, FunctionalMark } from "../types";
import type { TechCmd } from "./tech-parse";
import { facesOf } from "./tech-faces";
import { techLine, techMarks } from "./tech-table";

export const TECH_MAX = 30;
export const TECH_TEXT_MAX = 200;
export const TECH_FIELD_MAX = 80;
export const TECH_FACES_MAX = 12;

/** slova zkoušky, měření a dokladu */
const INSPECT = /kontrol|ov[ěe][řr]|m[ěe][řr]|protokol|atest|zkou[šs]|doklad|certifik|inspect|check|verif|measur|report|test|pr[üu]f|mess|nachweis|zeugnis/i;

const faceKey = (m: FunctionalMark) => facesOf(m).map((f) => f.face!.index).sort((a, b) => a - b).join(",");
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

export async function techOp(cmd: TechCmd, ctx: OpCtx, geo: { faceGeom: (i: number) => Promise<FunctionalMark["geom"]>; printOf: (i: number) => Promise<FunctionalMark["print"] | null> }): Promise<void> {
  const r = runOf(ctx);
  const d = r.doc;
  if (d.kind === "draft") throw new Error(tr("podmínka: samostatný 2D výkres nemá model – podmínky zapište textem (2d text)"));
  const all = d.functional ?? [];
  const mine = techMarks(d);
  const commit = (next: FunctionalMark[], text: string) => {
    r.doc = { ...d, functional: next };
    if (!next.length) delete r.doc.functional;
    r.changed = true;
    say(ctx, d.drawings?.length ? acceptLine(text, sheetTail()) : text);
  };
  if (cmd.kind === "condList") {
    say(ctx, mine.length ? [tr("Technické podmínky ({0}):", mine.length), ...mine.map((m, i) => `  ${techLine(d, m, i + 1)}`)].join("\n") : tr("Technické podmínky: žádné – přidejte je příkazem podmínka \"text\""));
    return;
  }
  const nth = (n: number) => {
    if (n > mine.length) throw new Error(tr("podmínka {0} neexistuje – podmínek je {1}", n, mine.length));
    return mine[n - 1];
  };
  if (cmd.kind === "condClear") {
    if (!mine.length) throw new Error(tr("podmínka: není co smazat"));
    const out = cmd.n === "all" ? mine : [nth(cmd.n)];
    commit(all.filter((m) => !out.includes(m)), cmd.n === "all" ? tr("✓ technické podmínky smazány ({0})", out.length) : tr("✓ podmínka {0} smazána – ostatní se přečíslovaly", cmd.n));
    return;
  }
  const old = cmd.n !== undefined ? nth(cmd.n) : undefined;
  if (!old && mine.length >= TECH_MAX) throw new Error(tr("podmínka: nejvýš {0} podmínek na díl", TECH_MAX));
  if (cmd.text.length > TECH_TEXT_MAX) throw new Error(tr("podmínka: text má {0} znaků, nejvýš {1} – rozdělte ho na víc podmínek", cmd.text.length, TECH_TEXT_MAX));
  for (const s of [cmd.operation, cmd.place, cmd.check]) if (s && s.length > TECH_FIELD_MAX) throw new Error(tr("podmínka: „{0}“ je moc dlouhé, nejvýš {1} znaků", s, TECH_FIELD_MAX));
  const bound = cmd.face !== undefined || !!cmd.feature || !!cmd.place || !!cmd.operation;
  if (!bound) {
    const cls = classifyNote(cmd.text);
    const bad = cls?.parts ?? [];
    // jen čistý údaj („Kalit 58 HRC“) – věta o zkoušce nebo dokladu („Atest materiálu“, „Ověřit tvrdost po kalení“) je podmínka
    if (bad.length && !cls!.mixed && !INSPECT.test(cmd.text) && (/\d/.test(cmd.text) || cmd.text.split(/\s+/).length <= 3)) throw scopedError("drawing.note-title-data", tr("model"), tr("„{0}“ platí pro celý díl a patří do razítka ({1}): {2}; podmínku jedné plochy zapište s plochou: podmínka F3 \"…\"", cmd.text, bad.map((p) => titleDataLabel(p.key)).join(", "), titleHint(bad)));
  }
  let target: Partial<FunctionalMark> = {};
  if (cmd.face !== undefined) {
    if (d.kind === "assembly") throw new Error(tr("podmínka: v sestavě se místo píše slovy nebo názvem komponenty, plocha F… patří dílu"));
    const at = async (i: number) => {
      const geom = await geo.faceGeom(i);
      const print = await geo.printOf(i);
      return { face: { index: i }, ...(geom ? { geom } : {}), ...(print ? { print } : {}), rev: modelRev(d) };
    };
    if ((cmd.also?.length ?? 0) >= TECH_FACES_MAX) throw new Error(tr("podmínka: nejvýš {0} ploch na jednu podmínku", TECH_FACES_MAX));
    target = await at(cmd.face);
    const also = [];
    for (const i of cmd.also ?? []) also.push(await at(i));
    if (also.length) target.also = also;
  } else if (cmd.feature) {
    const f = [...d.features, ...(d.components ?? [])].find((x) => fold(x.name) === fold(cmd.feature!));
    if (!f) throw new Error(tr("podmínka: „{0}“ v modelu není – {1}", cmd.feature, [...d.features, ...(d.components ?? [])].map((x) => x.name).join(", ") || "—"));
    target = { feature: f.id };
  }
  let id = old?.id;
  for (let n = 1; !id; n++) if (!all.some((m) => m.id === `f${n}`)) id = `f${n}`;
  const mark: FunctionalMark = { id, kind: "condition", by: "agent", ...target, text: cmd.text, ...(cmd.operation ? { operation: cmd.operation } : {}), ...(cmd.place ? { place: cmd.place } : {}), ...(cmd.check ? { check: cmd.check } : {}) };
  const same = mine.find((m) => m !== old && fold(m.text!) === fold(cmd.text) && faceKey(m) === faceKey(mark) && m.feature === mark.feature && (m.operation ?? "") === (mark.operation ?? "") && (m.place ?? "") === (mark.place ?? ""));
  if (same) throw new Error(tr("podmínka: stejná už je zapsaná jako č. {0}", mine.indexOf(same) + 1));
  const next = old ? all.map((m) => (m === old ? mark : m)) : [...all, mark];
  const n = old ? cmd.n! : mine.length + 1;
  commit(next, old ? tr("✓ podmínka {0} změněna", techLine(d, mark, n)) : tr("✓ podmínka {0}", techLine(d, mark, n)));
}
