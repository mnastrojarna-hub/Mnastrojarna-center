/** Vlna 27 (VM27-02 až VM27-05): rozbor `výkres pohled <pohled> …` a `výkres pohled promítnout …` – provedení v view-cmd.ts */
import type { RawTok, ViewRef } from "../agent-drawing";
import { tr } from "../i18n";
import type { Vec2, Vec3 } from "../types";
import { EXPLODE_LIM } from "./explode";
import { ISO_PRESETS, type IsoStyle, type TangentMode } from "./view-geom";

export type ViewSetCmd =
  | { op: "view"; view: ViewRef; scale?: number | "auto"; move?: Vec2; crop?: [Vec2, Vec2] | null; dir?: Vec3; up?: Vec3; rot?: number; style?: IsoStyle; /** rozložit sestavu (null = složit) */ explode?: { pct?: number; axis?: "X" | "Y" | "Z" | "auto" } | null; flip?: boolean; /** skryté hrany pohledu (auto = podle listu) */ hidden?: boolean | "auto"; tangent?: TangentMode | "full"; /** šrafy řezu: úhel proti směru hodin [°] a rozteč [mm listu]; null = podle listu */ hatch?: { angle?: number; step?: number } | null }
  /** skryté a tečné hrany všech pohledů listu najednou */
  | { op: "edges"; hidden?: boolean | "auto"; tangent?: TangentMode | "full" }
  | { op: "project"; from: ViewRef; to: "l" | "r" | "t" | "b" };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const VIEWS: Record<string, string> = {
  predni: "front", front: "front", vorne: "front", narys: "front", vorderansicht: "front", hlavni: "front",
  zadni: "back", back: "back", hinten: "back", zezadu: "back", horni: "top", top: "top", shora: "top", oben: "top", pudorys: "top", draufsicht: "top",
  spodni: "bottom", bottom: "bottom", zdola: "bottom", zespodu: "bottom", unten: "bottom", levy: "left", left: "left", zleva: "left", links: "left", bokorys: "left",
  pravy: "right", right: "right", zprava: "right", rechts: "right", iso: "iso", izometrie: "iso", isometric: "iso", isometrie: "iso", izo: "iso",
};
const W = {
  scale: ["meritko", "scale", "massstab"], move: ["posun", "move", "shift", "verschieben", "versatz"], crop: ["vyrez", "crop", "ausschnitt"],
  dir: ["smer", "direction", "richtung"], up: ["nahoru", "up", "oben"], rot: ["otocit", "otoceni", "rotate", "rotation", "drehen", "drehung"], flip: ["otocit", "obratit", "flip", "umkehren", "rotate", "drehen"],
  style: ["styl", "style", "stil"], section: ["rez", "section", "schnitt"], aux: ["pomocny", "aux", "hilfsansicht"], project: ["promitnout", "project", "projizieren"], view: ["pohled", "view", "ansicht"], all: ["vse", "vsechny", "all", "alle"],
  explode: ["rozlozit", "rozlozeny", "rozlozene", "explode", "exploded", "explodieren", "explosion"], collapse: ["slozit", "slozeny", "collapse", "assembled", "zusammensetzen", "zusammenfugen"], axis: ["osa", "axis", "achse"],
  hatch: ["srafy", "srafovani", "hatch", "hatching", "schraffur"], step: ["roztec", "spacing", "pitch", "abstand"], angle: ["uhel", "angle", "winkel"],
  hidden: ["skryte", "hidden", "verdeckt", "verdeckte"], tangent: ["tecne", "tangent", "tangents", "tangenten"], thin: ["tence", "tenke", "tenka", "thin", "dunn"], full: ["plne", "obrys", "full", "solid", "voll", "ano", "yes", "ja"], yes: ["ano", "yes", "ja", "on", "an", "carkovane", "dashed", "gestrichelt"],
};
const STYLES: Record<string, IsoStyle> = { hrany: "edges", edges: "edges", kanten: "edges", skryte: "hidden", hidden: "hidden", verdeckt: "hidden", stinovany: "shaded", stinovane: "shaded", shaded: "shaded", schattiert: "shaded" };
const DIRS: Record<string, "l" | "r" | "t" | "b"> = { vpravo: "r", right: "r", rechts: "r", vlevo: "l", left: "l", links: "l", nahoru: "t", up: "t", oben: "t", dolu: "b", down: "b", unten: "b" };
const NO = ["ne", "no", "nein", "zrusit", "cely"];
const OFF = ["ne", "no", "nein", "off", "aus", "vypnout"];

export const VIEW_SET_USAGE = () => tr("výkres pohled <přední|horní|levý|iso|řez|B> měřítko 1:5|auto · posun dx dy · výřez x1 y1 x2 y2|ne · otočit; iso: směr přední-levý-horní, otočit 90, styl stínovaný · skryté ano|ne|auto · tečné tence|ne|plně (i výkres pohled vše …) · šrafy 30 rozteč 2|auto; výkres pohled promítnout přední vpravo");

/** text za `výkres` → povel; null = jiný příkaz (pomocný pohled, volba pohledů) */
export function parseViewSet(rt: RawTok[]): ViewSetCmd | null {
  const w = rt.map((t) => (t.q || t.key ? "" : fold(t.s)));
  if (!W.view.includes(w[0])) return null;
  if (W.aux.includes(w[1]) && !/^[a-z]$/.test(w[2] ?? "")) return null;
  const view = (i: number): [ViewRef, number] | null => {
    if (VIEWS[w[i]]) return [VIEWS[w[i]], 1];
    const l = /^[b-z]$/.test(w[i + 1] ?? "") ? w[i + 1].toUpperCase() : "";
    if (W.section.includes(w[i])) return l ? [`cut:${l}`, 2] : ["section", /^a([-–]?a)?$/.test(w[i + 1] ?? "") ? 2 : 1];
    if (W.aux.includes(w[i]) && l) return [`aux:${l}`, 2];
    if (/^[b-z]$/.test(w[i] ?? "")) return [`aux:${w[i].toUpperCase()}`, 1];
    return null;
  };
  if (W.project.includes(w[1])) {
    const v = view(2);
    const to = v ? DIRS[w[2 + v[1]]] : undefined;
    if (!v || !to) throw new Error(tr("výkres pohled promítnout <pohled> vpravo|vlevo|nahoru|dolů"));
    return { op: "project", from: v[0], to };
  }
  /** `skryté ano|ne|auto` a `tečné tence|ne|plně` od slova i; vrací počet slov, 0 = jiné slovo */
  const edges = (i: number, to: { hidden?: boolean | "auto"; tangent?: TangentMode | "full" }): number => {
    const x = w[i + 1] ?? "";
    if (W.hidden.includes(w[i])) {
      if (![...W.yes, ...OFF, "auto"].includes(x)) throw new Error(tr("skryté hrany pohledu: ano (čárkovaně), ne, nebo auto (jako list)"));
      to.hidden = x === "auto" ? "auto" : W.yes.includes(x);
      return 2;
    }
    if (W.tangent.includes(w[i])) {
      if (![...W.thin, ...W.full, ...OFF].includes(x)) throw new Error(tr("tečné hrany pohledu: tence, ne, nebo plně (jako obrys)"));
      to.tangent = W.thin.includes(x) ? "thin" : OFF.includes(x) ? "off" : "full";
      return 2;
    }
    return 0;
  };
  if (W.all.includes(w[1]) && (W.hidden.includes(w[2]) || W.tangent.includes(w[2]))) {
    const c: Extract<ViewSetCmd, { op: "edges" }> = { op: "edges" };
    for (let i = 2; i < rt.length; ) {
      const n = edges(i, c);
      if (!n) throw new Error(`${tr("výkres pohled: nečekané „{0}“", rt[i].s)} – ${VIEW_SET_USAGE()}`);
      i += n;
    }
    return c;
  }
  const v = view(1);
  if (!v) return null;
  let i = 1 + v[1];
  const num = (k: number): number => {
    const s = (rt[k]?.s ?? "").replace("−", "-").replace(",", ".");
    const n = s === "" ? NaN : Number(s);
    if (!Number.isFinite(n)) throw new Error(`${tr("výkres pohled: čekám číslo místo „{0}“", rt[k]?.s ?? "")} – ${VIEW_SET_USAGE()}`);
    return n;
  };
  const isNum = (k: number) => /^[+\-−]?(\d+([.,]\d*)?|[.,]\d+)$/.test(rt[k]?.s ?? "");
  const cmd: Extract<ViewSetCmd, { op: "view" }> = { op: "view", view: v[0] };
  const iso = v[0] === "iso";
  if (i >= rt.length) throw new Error(VIEW_SET_USAGE());
  const isoOnly = (what: string) => {
    if (!iso) throw new Error(tr("{0} se nastavuje jen u ISO pohledu", what));
  };
  while (i < rt.length) {
    const t = w[i];
    const e = edges(i, cmd);
    if (e) {
      i += e;
      continue;
    }
    if (W.scale.includes(t)) {
      const s = w[i + 1] ?? "";
      const m = /^(\d+(?:[.,]\d+)?):(\d+(?:[.,]\d+)?)$/.exec(s);
      if (["auto", "listu", "sheet", "blatt"].includes(s)) cmd.scale = "auto";
      else if (m && num0(m[1]) > 0 && num0(m[2]) > 0) cmd.scale = num0(m[1]) / num0(m[2]);
      else throw new Error(tr("měřítko pohledu jako 1:5, 2:1 nebo auto (jako list)"));
      i += 2;
    } else if (W.move.includes(t)) {
      cmd.move = [num(i + 1), num(i + 2)];
      i += 3;
    } else if (W.crop.includes(t)) {
      if (NO.includes(w[i + 1])) {
        cmd.crop = null;
        i += 2;
      } else {
        cmd.crop = [[num(i + 1), num(i + 2)], [num(i + 3), num(i + 4)]];
        if (Math.abs(cmd.crop[0][0] - cmd.crop[1][0]) < 1e-6 || Math.abs(cmd.crop[0][1] - cmd.crop[1][1]) < 1e-6) throw new Error(tr("výřez: dva protější rohy x1 y1 x2 y2 (mm modelu v rovině pohledu)"));
        i += 5;
      }
    } else if (W.hatch.includes(t)) {
      i++;
      if (["auto", ...NO].includes(w[i])) {
        cmd.hatch = null;
        i++;
        continue;
      }
      const h: { angle?: number; step?: number } = {};
      for (; i < rt.length; ) {
        if (W.angle.includes(w[i])) h.angle = num(++i);
        else if (W.step.includes(w[i])) h.step = num(++i);
        else if (isNum(i)) h[h.angle === undefined ? "angle" : "step"] = num(i);
        else break;
        i++;
      }
      if (h.angle === undefined && h.step === undefined) throw new Error(tr("šrafy: úhel a rozteč v mm listu, např. šrafy 30 rozteč 2, nebo šrafy auto"));
      cmd.hatch = checkHatch(h);
    } else if (W.dir.includes(t)) {
      isoOnly(tr("směr"));
      const p = ISO_PRESETS.find((x) => x.words.includes(w[i + 1]));
      if (p) {
        cmd.dir = p.dir;
        i += 2;
      } else if (isNum(i + 1)) {
        cmd.dir = [num(i + 1), num(i + 2), num(i + 3)];
        if (Math.hypot(...cmd.dir) < 1e-9) throw new Error(tr("směr ISO pohledu nesmí být nulový"));
        i += 4;
      } else throw new Error(tr("směr ISO pohledu: {0}, nebo tři čísla dx dy dz", ISO_PRESETS.map((x) => x.words[0]).join(", ")));
    } else if (W.explode.includes(t) || W.collapse.includes(t)) {
      isoOnly(tr("rozložení sestavy"));
      i++;
      if (W.collapse.includes(t) || OFF.includes(w[i])) {
        cmd.explode = null;
        if (OFF.includes(w[i])) i++;
        continue;
      }
      const x: { pct?: number; axis?: "X" | "Y" | "Z" | "auto" } = {};
      for (; i < rt.length; i++) {
        if (W.axis.includes(w[i])) {
          const a = w[++i];
          if (!["x", "y", "z", "auto"].includes(a)) throw new Error(tr("rozložení sestavy: osa X, Y, Z nebo auto"));
          x.axis = a === "auto" ? "auto" : (a.toUpperCase() as "X" | "Y" | "Z");
        } else if (/^\d+([.,]\d+)?\s*%$/.test(rt[i].s)) x.pct = num0(rt[i].s.replace("%", "").trim());
        else if (isNum(i)) x.pct = num(i);
        else if (rt[i].s !== "%") break;
      }
      if (x.pct !== undefined && !(x.pct >= EXPLODE_LIM.min && x.pct <= EXPLODE_LIM.max)) throw new Error(tr("rozložení sestavy: mezery {0} až {1} %", EXPLODE_LIM.min, EXPLODE_LIM.max));
      cmd.explode = x;
    } else if (iso && W.up.includes(t)) {
      cmd.up = [num(i + 1), num(i + 2), num(i + 3)];
      i += 4;
    } else if (iso && W.rot.includes(t)) {
      cmd.rot = ((num(i + 1) % 360) + 360) % 360;
      i += 2;
    } else if (W.style.includes(t)) {
      isoOnly(tr("styl"));
      const s = STYLES[w[i + 1]];
      if (!s) throw new Error(tr("styl ISO pohledu: hrany, skryté nebo stínovaný"));
      cmd.style = s;
      i += 2;
    } else if (!iso && W.flip.includes(t) && !isNum(i + 1)) {
      cmd.flip = true;
      i++;
    } else throw new Error(`${tr("výkres pohled: nečekané „{0}“", rt[i].s)} – ${VIEW_SET_USAGE()}`);
  }
  return cmd;
}
/** meze šraf: rozteč, která se dá vytisknout i vidět */
export function checkHatch(h: { angle?: number; step?: number }): { angle?: number; step?: number } {
  if (h.step !== undefined && !(h.step >= 0.7 && h.step <= 20)) throw new Error(tr("rozteč šraf: 0,7 až 20 mm listu"));
  return { ...(h.angle !== undefined ? { angle: (((Math.round(h.angle * 100) / 100) % 180) + 180) % 180 } : {}), ...(h.step !== undefined ? { step: h.step } : {}) };
}
const num0 = (s: string) => Number(s.replace(",", "."));

