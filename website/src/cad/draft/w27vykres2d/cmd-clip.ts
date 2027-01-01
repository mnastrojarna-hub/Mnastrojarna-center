/**
 * Schránka výkresu (DD27-11): vyjmout, kopírovat, vložit – i mezi otevřenými výkresy a okny prohlížeče. Vloží se i potřebné
 * vrstvy, styly a bloky; různé jednotky se přepočtou (stejné slučování jako u příkazu import).
 */
import { tr } from "../../i18n";
import { registerCommand, type CmdCtx, type CmdGen } from "../commands";
import { pickObjects, nothing, unlocked } from "../edit/shared";
import { boxUnion, xfMove, type Box } from "../geom";
import { mergeDraftInto } from "../io/merge";
import { entityBox, kindOf } from "../kinds";
import { dependentBlocks, insertedBlocks } from "../layout/blocks";
import type { DraftEntity, DraftModel, NewEntity, Vec2 } from "../model";
import { setSelection } from "../session";
import { noteBug } from "../../w28hlaseni/quiet";
import { allowed } from "../../w28omezeni/gate";

/** obsah schránky: malý výkres jen s vybranými prvky a tím, co potřebují; `base` = levý dolní roh */
export type DraftClip = { model: DraftModel; base: Vec2; n: number };
const KEY = "mcad.2d.schranka";
let clip: DraftClip | null = null;
export const clipOf = (): DraftClip | null => {
  if (clip) return clip;
  try {
    const s = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    if (s) clip = JSON.parse(s) as DraftClip;
  } catch (bug0) {
    noteBug(bug0, "cmd-clip.clipOf");
    /* nečitelná schránka = prázdná */
  }
  return clip;
};
/** jen pro testy a zavření výkresu */
export const setClip = (c: DraftClip | null) => void (clip = c);

export function makeClip(m: DraftModel, list: DraftEntity[]): DraftClip | null {
  if (!list.length) return null;
  const ctx = { model: m };
  let box: Box | null = null;
  for (const e of list) {
    const b = entityBox(e, ctx);
    if (b) box = box ? boxUnion(box, b) : b;
  }
  const blocks = dependentBlocks(m, insertedBlocks(m, list));
  const bl = (m.blocks ?? []).filter((b) => blocks.has(b.name));
  const used = new Set([...list, ...bl.flatMap((b) => b.entities)].map((e) => e.layer));
  const model: DraftModel = { ...m, id: "schranka", entities: list, layers: m.layers.filter((l) => l.name === "0" || used.has(l.name)), blocks: bl, layouts: undefined, ext: undefined };
  return { model, base: box ? [box.x0, box.y0] : [0, 0], n: list.length };
}

function store(c: CmdCtx, ids: string[]): boolean {
  const list = ids.map((id) => c.tx.get(id)).filter((e): e is DraftEntity => !!e);
  const k = makeClip(c.tx.model, list);
  if (!k) return false;
  clip = k;
  if (c.interactive && allowed("save"))
    try {
      const s = JSON.stringify(k);
      if (s.length < 3e6) localStorage.setItem(KEY, s);
      else localStorage.removeItem(KEY);
    } catch (bug0) {
      noteBug(bug0, "cmd-clip.store");
      /* plné úložiště: schránka funguje jen v tomhle okně */
    }
  return true;
}

registerCommand({
  id: "COPYCLIP",
  names: { cs: ["kopírovat-do-schránky", "do-schránky"], en: ["copyclip", "copy-to-clipboard"], de: ["in-zwischenablage"] },
  group: "modify",
  readonly: true,
  desc: () => tr("zkopíruje vybrané prvky do schránky; vložit je jde i do jiného otevřeného výkresu (Ctrl+C)"),
  usage: () => tr("kopírovat-do-schránky e3 e5 | kopírovat-do-schránky vše"),
  run: function* (c): CmdGen {
    const ids = yield* pickObjects(c, tr("Vyberte, co chcete zkopírovat"));
    if (!ids.length || !store(c, ids)) return nothing(c);
    c.log(tr("✓ ve schránce prvků: {0} – vložte je Ctrl+V, i do jiného výkresu", ids.length));
  },
});

registerCommand({
  id: "CUTCLIP",
  names: { cs: ["vyjmout"], en: ["cutclip", "cut"], de: ["ausschneiden"] },
  group: "modify",
  desc: () => tr("vyjme vybrané prvky do schránky (Ctrl+X)"),
  usage: () => tr("vyjmout e3 e5"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte, co chcete vyjmout")));
    if (!ids.length || !store(c, ids)) return nothing(c);
    for (const id of ids) c.tx.remove(id);
    setSelection(c.session, []);
    c.log(tr("✓ vyjmuto prvků: {0} – vložte je Ctrl+V", ids.length));
  },
});

registerCommand({
  id: "PASTECLIP",
  names: { cs: ["vložit-ze-schránky", "ze-schránky"], en: ["pasteclip", "paste"], de: ["aus-zwischenablage"] },
  group: "modify",
  desc: () => tr("vloží prvky ze schránky na zvolené místo (levý dolní roh), i z jiného výkresu; vrstvy, styly a bloky přidá, jednotky přepočte (Ctrl+V)"),
  usage: () => tr("vložit-ze-schránky 200,0 | vložit-ze-schránky původní"),
  run: function* (c): CmdGen {
    const k = clipOf();
    if (!k) return c.reject(tr("schránka je prázdná – nejdřív něco zkopírujte (Ctrl+C)"));
    const ctx = { model: k.model };
    const shown = k.model.entities.slice(0, 400);
    const at = yield {
      k: "point",
      msg: tr("Klikněte, kam vložit prvky ze schránky ({0})", k.n),
      kw: [{ id: "same", cs: "Původní místo", en: "Same place", de: "Gleiche Stelle", alias: ["původní", "puvodni", "same", "gleiche"] }],
      preview: (q): NewEntity[] => shown.flatMap((e) => {
        try {
          const n = kindOf(e)?.transform(e, xfMove(q[0] - k.base[0], q[1] - k.base[1]), ctx);
          return n ? [n as NewEntity] : [];
        } catch (bug0) {
          noteBug(bug0, "cmd-clip.preview");
          return [];
        }
      }),
    };
    const rep = mergeDraftInto(c.tx, k.model);
    if (at.k === "point") {
      const m = xfMove(at.p[0] - k.base[0] * rep.scale, at.p[1] - k.base[1] * rep.scale);
      const kc = c.kctx();
      for (const id of rep.ids) {
        const e = c.tx.get(id)!;
        const n = kindOf(e)?.transform(e, m, kc);
        if (n) c.tx.put({ ...n, id, layer: e.layer } as DraftEntity, true);
      }
    }
    setSelection(c.session, rep.selectable);
    c.log(tr("✓ vloženo prvků: {0}", rep.entities));
    if (rep.layers.length) c.log(tr("přidané vrstvy: {0}", rep.layers.join(", ")));
    if (rep.keptBlocks.length) c.log(tr("⚠ blok stejného jména už tu je, použil se zdejší: {0}", rep.keptBlocks.join(", ")));
    if (Math.abs(rep.scale - 1) > 1e-12) c.log(tr("jednotky přepočteny: × {0}", +rep.scale.toPrecision(6)));
  },
});
