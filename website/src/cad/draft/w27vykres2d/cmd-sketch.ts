/** Příkaz POUŽÍT-JAKO-SKICU (DD27-10): výkres, pohled nebo výběr → skica 3D dílu, volitelně rovnou Vysunout / Rotovat. */
import { tr } from "../../i18n";
import { issueText } from "../../profile-check";
import type { PlaneName } from "../../types";
import { registerCommand, type DraftPart } from "../commands";
import { shopNumber } from "./measure";
import { sketchPart, type SketchThen } from "./part-doc";
import { shopParse } from "./rescale";
import type { ToSketchOpts } from "./to-sketch";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const is = (w: string, ...l: string[]) => l.includes(w);

registerCommand({
  id: "USESKETCH",
  names: { cs: ["použít-jako-skicu", "pouzit-jako-skicu"], en: ["usesketch"], de: ["als-skizze"] },
  group: "output",
  readonly: true,
  desc: () => tr("udělá z výkresu skicu 3D dílu: bez rámečku, kót, textů a os; volby pohled 1…, vše, vybrané, mezera, měřítko, střed, rovina XY/XZ/YZ, vysunout N, rotovat x/y, do „Díl“"),
  usage: () => tr("použít-jako-skicu | použít-jako-skicu vysunout 12 | použít-jako-skicu pohled 2 mezera 0.2 rovina XZ | použít-jako-skicu rotovat x | použít-jako-skicu vysunout 5 do \"Deska\""),
  line: (c, a) => {
    const o: ToSketchOpts & { plane?: PlaneName; then?: SketchThen } = {};
    let into: string | null = null;
    const ids = a.filter((x) => /^e\d+$/i.test(x)).map((x) => x.toLowerCase());
    if (ids.length) o.ids = ids;
    const num = (i: number, what: string) => {
      const v = shopParse(a[i] ?? "");
      if (!Number.isFinite(v)) throw new Error(tr("za „{0}“ patří číslo", what));
      return v;
    };
    for (let i = 0; i < a.length; i++) {
      const w = fold(a[i]);
      if (/^e\d+$/.test(w)) continue;
      if (is(w, "pohled", "view", "ansicht")) o.view = Math.round(num(++i, a[i - 1])) - 1;
      else if (is(w, "vse", "vsechno", "all", "alles")) o.view = -1;
      else if (is(w, "vybrane", "vyber", "selected", "auswahl")) o.ids = [...c.session.sel];
      else if (is(w, "mezera", "gap", "lucke")) o.gap = num(++i, a[i - 1]);
      else if (is(w, "meritko", "scale", "massstab")) o.scale = num(++i, a[i - 1]);
      else if (is(w, "stred", "center", "mitte")) o.origin = "center";
      else if (is(w, "roh", "corner", "ecke")) o.origin = "corner";
      else if (is(w, "puvodni", "keep", "original")) o.origin = "keep";
      else if (is(w, "neviditelne", "hidden", "verdeckte")) o.hidden = true;
      else if (is(w, "osy", "axes", "achsen")) o.axes = true;
      else if (is(w, "rovina", "plane", "ebene")) {
        const p = (a[++i] ?? "").toUpperCase();
        if (p !== "XY" && p !== "XZ" && p !== "YZ") throw new Error(tr("rovina je XY, XZ nebo YZ"));
        o.plane = p;
      } else if (is(w, "vysunout", "extrude", "extrudieren")) o.then = { kind: "extrude", d: num(++i, a[i - 1]) };
      else if (is(w, "odebrat", "cut", "schneiden") && o.then?.kind === "extrude") o.then.mode = "cut";
      else if (is(w, "rotovat", "revolve", "drehen")) {
        const x = fold(a[++i] ?? "");
        if (x !== "x" && x !== "y") throw new Error(tr("za „rotovat“ patří osa x nebo y"));
        o.then = { kind: "revolve", axis: x };
      } else if (is(w, "do", "into", "in")) into = a[++i] ?? null;
      else throw new Error(tr("neznámá volba „{0}“", a[i]));
    }
    if (o.ids && !o.ids.length) throw new Error(tr("Nejdřív ve výkresu něco vyberte"));
    const name = c.ui?.docName?.() ?? tr("Výkres");
    const p = sketchPart(c.tx.model, name, o);
    const s = p.sketch;
    if (!s.entities.length) throw new Error(tr("Tenhle pohled ve výkresu není; pohledů: {0}", s.views.length));
    const part: DraftPart = { features: p.features, into, name };
    c.out("part", part);
    c.out("sketch", { entities: s.entities.length, loops: p.loops, open: p.open, joined: s.joined, left: s.left, size: s.size, views: s.views.map((v) => ({ curves: v.curves, width: (v.box.x1 - v.box.x0) * s.k, height: (v.box.y1 - v.box.y0) * s.k })) });
    c.log(tr("✓ skica z výkresu: {0} × {1} mm, čar {2}, uzavřených obrysů {3}, pohled {4} z {5}", shopNumber(s.size?.[0] ?? 0), shopNumber(s.size?.[1] ?? 0), s.entities.length, p.loops, s.view < 0 ? tr("vše") : s.view + 1, s.views.length));
    const L = s.left;
    c.log(`· ${tr("vynecháno: rámeček a razítko {0}, kóty {1}, texty {2}, šrafy {3}, osy {4}, neviditelné hrany {5}, dvojité čáry {6}", L.frame, L.dims, L.texts, L.hatches, L.axes, L.hidden, L.duplicate)}${s.joined ? `; ${tr("spojeno mezer: {0}", s.joined)}` : ""}`);
    c.ui?.openPart?.(part);
    if (p.open) for (const i of s.profile.issues.slice(0, 4)) c.log(`⚠ ${issueText(i)}`);
  },
});
