/**
 * Vlna 27 (VM27-02 až VM27-05): textové nastavení jednoho pohledu listu – totéž, co nabízí okno pohledu ve výkresu.
 *  - `výkres pohled <přední|…|iso|řez|B> měřítko 1:5|auto` · `posun dx dy` (mm listu, y nahoru) · `výřez x1 y1 x2 y2|ne`
 *  - `výkres pohled iso směr přední-pravý-horní|dx dy dz [nahoru ux uy uz]` · `otočit 90` · `styl hrany|skryté|stínovaný`
 *  - `výkres pohled <…|vše> skryté ano|ne|auto` · `tečné tence|ne|plně` – hrany jen v tomto pohledu / ve všech
 *  - `výkres pohled promítnout přední vpravo|vlevo|nahoru|dolů`
 *  - `výkres pohled B otočit` / `výkres pohled řez otočit` – pohled z druhé strany
 */
import { camOf, scaleLabel, type DrawingOptions, type DrawingResult, type ViewKey } from "../drawing";
import { agentToView, findView } from "../drawing-marks";
import { tr } from "../i18n";
import type { CutSectionOpt } from "../drawing-views";
import { nextRevolvedLabel, nextViewLetter } from "../drawing-views-agent";
import type { DrawingDoc, Vec2, Vec3 } from "../types";
import type { ViewSetCmd } from "./view-cmd-parse";
import type { ExplodeOpt } from "./explode";
import { ISO_PRESETS, isoPresetOf, projectedView, rect4, type IsoOpt, type TangentMode, type ViewOpt } from "./view-geom";

export { parseViewSet, VIEW_SET_USAGE, type ViewSetCmd } from "./view-cmd-parse";

/** sloučí nastavení pohledu; prázdné hodnoty se neukládají */
export function withViewOpt(o: Partial<DrawingOptions>, key: string, patch: { [K in keyof ViewOpt]?: ViewOpt[K] | null }): Partial<DrawingOptions> {
  const cur = { ...(o.viewOpts?.[key] ?? {}), ...patch } as Record<string, unknown>;
  for (const k of Object.keys(cur)) if (cur[k] == null) delete cur[k];
  if (Array.isArray(cur.move) && !cur.move[0] && !cur.move[1]) delete cur.move;
  const all = { ...(o.viewOpts ?? {}) };
  if (Object.keys(cur).length) all[key] = cur as ViewOpt;
  else delete all[key];
  return { viewOpts: Object.keys(all).length ? all : undefined };
}
/** skryté a tečné hrany jednoho pohledu; u ISO pohledu jsou skryté hrany jeho vzhled */
export function withEdges(o: Partial<DrawingOptions>, key: string, e: { hidden?: boolean | "auto"; tangent?: TangentMode | "full" }): Partial<DrawingOptions> {
  const iso = key === "iso" && e.hidden !== undefined ? withIso(o, { style: e.hidden === true ? "hidden" : o.isoView?.style === "hidden" ? "edges" : o.isoView?.style }) : {};
  return { ...iso, ...withViewOpt(o, key, { ...(e.hidden !== undefined && key !== "iso" ? { hidden: e.hidden === "auto" ? null : e.hidden } : {}), ...(e.tangent !== undefined ? { tangent: e.tangent === "full" ? null : e.tangent } : {}) }) };
}
/** totéž ve všech pohledech; `keys` = pohledy na listu */
export function withEdgesAll(o: Partial<DrawingOptions>, keys: readonly string[], e: Parameters<typeof withEdges>[2]): Partial<DrawingOptions> {
  let p: Partial<DrawingOptions> = {};
  for (const k of keys) if (!k.startsWith("detail:")) p = { ...p, ...withEdges({ ...o, ...p }, k, e) };
  return p;
}
const edgesText = (e: Parameters<typeof withEdges>[2]) => [
  ...(e.hidden === undefined ? [] : [e.hidden === "auto" ? tr("skryté hrany jako list") : e.hidden ? tr("skryté hrany čárkovaně") : tr("bez skrytých hran")]),
  ...(e.tangent === undefined ? [] : [e.tangent === "thin" ? tr("tečné hrany tence") : e.tangent === "off" ? tr("bez tečných hran") : tr("tečné hrany jako obrys")]),
];
export function withIso(o: Partial<DrawingOptions>, patch: Partial<IsoOpt>): Partial<DrawingOptions> {
  const n: IsoOpt = { ...(o.isoView ?? {}), ...patch };
  if (patch.dir && !patch.up) delete n.up;
  if (n.dir && !n.up && isoPresetOf(n.dir)?.id === "pph") delete n.dir;
  if (!n.rot) delete n.rot;
  if (n.style === "edges") delete n.style;
  if (!n.explode) delete n.explode;
  else if (!n.explode.axis) n.explode = { pct: n.explode.pct };
  return { isoView: Object.keys(n).length ? n : undefined };
}
/** obrátí směr pohledu: řez A–A, řez lomenou čarou nebo pomocný pohled */
export function withFlip(o: Partial<DrawingOptions>, key: string): Partial<DrawingOptions> | null {
  const tog = <T extends { label: string; flip?: boolean }>(l: T[] | undefined, label: string) => (l?.some((x) => x.label === label) ? l.map((x) => (x.label === label ? { ...x, flip: x.flip ? undefined : true } : x)) : null);
  if (key === "section") return o.section ? { section: { ...o.section, flip: o.section.flip ? undefined : true }, sectionIn: undefined } : null;
  if (key.startsWith("cut:")) return ((l) => (l ? { cuts: l } : null))(tog(o.cuts, key.slice(4)));
  if (key.startsWith("aux:")) return ((l) => (l ? { aux: l } : null))(tog(o.aux, key.slice(4)));
  return null;
}
/** druh přímého řezu: celý řez / vynesený / sklopený průřez – změna označení (B ↔ S1), nastavení starého pohledu se zahodí */
export function withCutForm(o: DrawingOptions, label: string, form: CutSectionOpt["form"] | "cut"): { patch: Partial<DrawingOptions>; key: string } | null {
  const c = o.cuts?.find((x) => x.label === label);
  if (!c || c.pts.length !== 2 || c.kind !== "stepped") return null;
  const f = form === "cut" ? undefined : form;
  const rest = { ...o, cuts: o.cuts!.filter((x) => x !== c) };
  const to = (c.form === "revolved") === (f === "revolved") ? label : f === "revolved" ? nextRevolvedLabel(rest) : nextViewLetter(rest, f === "removed");
  const { form: _f, at: _at, ...base } = c;
  void _f;
  const n: CutSectionOpt = { ...base, label: to, ...(f ? { form: f } : {}), ...(f === "revolved" || !_at ? {} : { at: _at }) };
  return { patch: { cuts: o.cuts!.map((x) => (x === c ? n : x)), ...(to !== label ? dropViewOpt(o, `cut:${label}`) : {}) }, key: `cut:${to}` };
}
/** posun svislé / vodorovné čáry řezu tažením: jen napříč a tak, aby zůstala na dílu (v = rozsah pohledu v mm modelu) */
export function cutShiftInside(pts: Vec2[], v: { x0: number; y0: number; w: number; h: number }, [dx, dy]: Vec2): Vec2 {
  const keep = (at: number, lo: number, len: number, d: number) => Math.min(lo + len - 0.1, Math.max(lo + 0.1, at + d)) - at;
  if (Math.abs(pts[0][0] - pts[1][0]) < 1e-6) return [keep(pts[0][0], v.x0, v.w, dx), 0];
  if (Math.abs(pts[0][1] - pts[1][1]) < 1e-6) return [0, keep(pts[0][1], v.y0, v.h, dy)];
  return [dx, dy];
}
/** posune čáru řezu o [dx, dy] mm modelu v rovině pohledu (y dolů jako obraz) */
export const withCutShift = (o: Partial<DrawingOptions>, label: string, [dx, dy]: Vec2): Partial<DrawingOptions> => ({ cuts: o.cuts?.map((c) => (c.label === label ? { ...c, pts: c.pts.map((q): Vec2 => [Math.round((q[0] + dx) * 1e4) / 1e4, Math.round((q[1] + dy) * 1e4) / 1e4]) } : c)) });
/** nastavení pohledu, který z listu mizí (jinak by ho převzal další pohled se stejným písmenem) */
export function dropViewOpt(o: Partial<DrawingOptions>, key: string): Partial<DrawingOptions> {
  if (!o.viewOpts?.[key]) return {};
  const { [key]: _x, ...rest } = o.viewOpts;
  void _x;
  return { viewOpts: Object.keys(rest).length ? rest : undefined };
}
const HV: ViewKey[] = ["front", "top", "left", "right", "back", "bottom"];
/** pohled, který vznikne promítnutím z `from` (klíč), nebo null */
export function projectFrom(o: Partial<DrawingOptions>, cam: { d: Vec3; x: Vec3 }, to: "l" | "r" | "t" | "b"): ViewKey | null {
  const cams = Object.fromEntries(HV.map((k) => [k, camOf(k, o.rotation ?? 0)]));
  return projectedView(cam, to, o.projection ?? "E", cams) as ViewKey | null;
}

const NAMES: Record<string, string> = { front: "Zepředu", top: "Shora", left: "Zleva", right: "Zprava", back: "Zezadu", bottom: "Zdola", iso: "ISO", section: "Řez A–A" };
export const viewTitle = (k: string) => (NAMES[k] ? tr(NAMES[k]) : k.startsWith("aux:") ? tr("Pohled {0}", k.slice(4)) : /^cut:S\d/.test(k) ? tr("Sklopený průřez {0}", k.slice(4)) : k.startsWith("cut:") ? tr("Řez {0}–{0}", k.slice(4)) : k);

type Ctx = { sheet: () => DrawingDoc; put: (s: DrawingDoc) => void; compute: () => Promise<DrawingResult> };
export async function applyViewSet(ctx: Ctx, cmd: ViewSetCmd): Promise<{ log: string[]; changed: boolean; open: boolean }> {
  const o = () => ctx.sheet().options as Partial<DrawingOptions>;
  const set = (p: Partial<DrawingOptions>) => ctx.put({ ...ctx.sheet(), options: { ...ctx.sheet().options, ...p } as Record<string, unknown> });
  const log: string[] = [];
  const res = await ctx.compute();
  if (cmd.op === "project") {
    const v = findView(res, o(), cmd.from);
    if (!v.cam) throw new Error(tr("pohled {0} nemá směr promítání", cmd.from));
    const k = projectFrom(o(), v.cam, cmd.to);
    if (!k) throw new Error(tr("z pohledu {0} tímto směrem základní pohled nevznikne – použijte pomocný pohled", viewTitle(v.key)));
    const views = (o().views ?? {}) as DrawingOptions["views"];
    if (views[k]) return { log: [tr("ℹ pohled {0} už na listu je", viewTitle(k))], changed: false, open: true };
    set({ views: { ...views, [k]: true } });
    const chk = await ctx.compute();
    log.push(tr("✓ promítnutý pohled {0} (z pohledu {1}, metoda {2})", viewTitle(k), viewTitle(v.key), (o().projection ?? "E") === "E" ? 1 : 3), ...chk.warnings.filter((x) => !res.warnings.includes(x)).map((x) => `⚠ ${x}`));
    return { log, changed: true, open: true };
  }
  if (cmd.op === "edges") {
    const keys = res.views.map((v) => v.key);
    if (o().views?.iso && !keys.includes("iso")) keys.push("iso");
    set(withEdgesAll(o(), keys, cmd));
    const chk = await ctx.compute();
    log.push(tr("✓ všechny pohledy: {0}", edgesText(cmd).join(" · ")), ...chk.warnings.filter((x) => !res.warnings.includes(x)).map((x) => `⚠ ${x}`));
    return { log, changed: true, open: true };
  }
  const key = cmd.view === "section" && !o().section && o().cuts?.some((c) => c.label === "A") ? "cut:A" : cmd.view;
  if (key === "iso" ? !o().views?.iso : !res.views.some((v) => v.key === key)) {
    if (key === "iso") set({ views: { ...(o().views as DrawingOptions["views"]), iso: true } });
    else throw new Error(tr("pohled {0} na listu není", viewTitle(key)));
  }
  const done: string[] = [];
  if (cmd.flip) {
    const p = withFlip(o(), key);
    if (!p) throw new Error(tr("otočit jde řez nebo pomocný pohled; u pohledu {0} zapněte pohled z druhé strany", viewTitle(key)));
    set(p);
    done.push(tr("pohled z druhé strany"));
  }
  if (cmd.scale !== undefined) {
    set(withViewOpt(o(), key, { scale: cmd.scale === "auto" ? null : cmd.scale }));
    done.push(cmd.scale === "auto" ? tr("měřítko jako list") : tr("měřítko {0}", scaleLabel(cmd.scale)));
  }
  if (cmd.move) {
    set(withViewOpt(o(), key, { move: [cmd.move[0], 0 - cmd.move[1]] }));
    done.push(tr("posun {0} {1} mm", cmd.move[0], cmd.move[1]));
  }
  if (cmd.crop !== undefined) {
    if (!HV.includes(key as ViewKey)) throw new Error(tr("výřez jde u pohledů zepředu, shora, zleva, zprava, zezadu a zdola"));
    set(withViewOpt(o(), key, { crop: cmd.crop ? rect4(agentToView(cmd.crop[0]), agentToView(cmd.crop[1])) : null }));
    done.push(cmd.crop ? tr("částečný pohled – výřez") : tr("celý pohled"));
  }
  if (cmd.hidden !== undefined || cmd.tangent !== undefined) {
    set(withEdges(o(), key, cmd));
    done.push(...edgesText(cmd));
  }
  if (cmd.hatch !== undefined) {
    if (!hasHatch(o(), key)) throw new Error(tr("pohled {0} šrafy nemá – úhel a rozteč jde nastavit u řezu a u pohledu s částečným řezem", viewTitle(key)));
    set(withViewOpt(o(), key, { hatch: cmd.hatch === null ? null : { ...(o().viewOpts?.[key]?.hatch ?? {}), ...cmd.hatch } }));
    done.push(hatchText(o().viewOpts?.[key]?.hatch));
  }
  if (cmd.explode !== undefined) {
    if (cmd.explode && !res.asmParts) throw new Error(tr("rozložit jde jen pohled sestavy s aspoň dvěma díly"));
    const cur = o().isoView?.explode;
    const x = cmd.explode && { pct: cmd.explode.pct ?? cur?.pct ?? 100, ...(cmd.explode.axis === "auto" ? {} : { axis: cmd.explode.axis ?? cur?.axis }) };
    set(withIso(o(), { explode: x ?? undefined }));
    done.push(explodeText(o().isoView?.explode));
  }
  if (cmd.dir || cmd.up || cmd.rot !== undefined || cmd.style) {
    set(withIso(o(), { ...(cmd.dir ? { dir: cmd.dir } : {}), ...(cmd.up ? { up: cmd.up } : {}), ...(cmd.rot !== undefined ? { rot: cmd.rot } : {}), ...(cmd.style ? { style: cmd.style } : {}) }));
    done.push(isoText(o().isoView));
  }
  const chk = await ctx.compute();
  log.push(`✓ ${viewTitle(key)}: ${done.join(" · ")}`, ...chk.warnings.filter((x) => !res.warnings.includes(x)).map((x) => `⚠ ${x}`));
  if (cmd.scale === undefined || cmd.scale === "auto" || key === "iso") return { log, changed: true, open: true };
  const v = chk.views.find((x) => x.key === key);
  if (v && Math.abs(v.s - cmd.scale) > 1e-9) log.push(tr("⚠ jediný pohled listu má měřítko listu – nastavte výkres měřítko {0}", scaleLabel(cmd.scale)));
  return { log, changed: true, open: true };
}
/** kreslí se v pohledu řezné plochy? (řez, průřez, částečný řez, řez na místě pohledu) */
export const hasHatch = (o: Partial<DrawingOptions>, key: string): boolean => key === "section" || key.startsWith("cut:") || !!o.brokenOut?.some((b) => b.view === key) || (!!o.section && o.sectionIn === key);
export function hatchText(h: ViewOpt["hatch"]): string {
  const f = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
  return h ? [tr("šrafy"), ...(h.angle !== undefined ? [`${f(h.angle)}°`] : []), ...(h.step !== undefined ? [tr("rozteč {0} mm", f(h.step))] : [])].join(" ") : tr("šrafy podle listu");
}
export const explodeText = (x: ExplodeOpt | undefined) => (x ? [tr("rozložená sestava, mezery {0} %", String(x.pct).replace(".", ",")), ...(x.axis ? [tr("osa {0}", x.axis)] : [])].join(" · ") : tr("složená sestava"));
export function isoText(i: IsoOpt | undefined): string {
  const p = isoPresetOf(i?.dir);
  const f = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
  return [i?.dir && (!p || i.up) ? tr("směr {0}", i.dir.map(f).join(" ")) : tr(p?.label ?? ISO_PRESETS[0].label), ...(i?.rot ? [tr("otočení {0}°", f(i.rot))] : []), ...(i?.style === "hidden" ? [tr("skryté hrany")] : i?.style === "shaded" ? [tr("stínovaný")] : [])].join(", ");
}
/** řádky skriptu (bez slova výkres), které nastavení pohledů zopakují; `n` = zápis čísla */
export function viewSetLines(o: Partial<DrawingOptions>, n: (x: number) => string, li: 0 | 1 | 2, scale: (s: number) => string): string[] {
  const t = (cs: string, en: string, de: string) => [cs, en, de][li];
  const name = (k: string) => (k === "section" ? t("řez", "section", "schnitt") : k.startsWith("cut:") ? `${t("řez", "section", "schnitt")} ${k.slice(4)}` : k.startsWith("aux:") ? `${t("pomocný", "aux", "hilfsansicht")} ${k.slice(4)}` : ({ front: t("přední", "front", "vorne"), top: t("horní", "top", "oben"), left: t("levý", "left", "links"), right: t("pravý", "right", "rechts"), back: t("zadní", "back", "hinten"), bottom: t("spodní", "bottom", "unten"), iso: "iso" } as Record<string, string>)[k]);
  const out: string[] = [];
  const add = (k: string, s: string) => (name(k) ? out.push(`${t("pohled", "view", "ansicht")} ${name(k)} ${s}`) : 0);
  for (const [k, v] of Object.entries(o.viewOpts ?? {})) {
    const p: string[] = [];
    if (v.scale) p.push(`${t("měřítko", "scale", "massstab")} ${scale(v.scale)}`);
    if (v.move) p.push(`${t("posun", "move", "versatz")} ${n(v.move[0])} ${n(-v.move[1])}`);
    if (v.crop) p.push(`${t("výřez", "crop", "ausschnitt")} ${n(v.crop[0])} ${n(-v.crop[3])} ${n(v.crop[2])} ${n(-v.crop[1])}`);
    if (v.hidden !== undefined) p.push(`${t("skryté", "hidden", "verdeckt")} ${v.hidden ? t("ano", "yes", "ja") : t("ne", "no", "nein")}`);
    if (v.tangent) p.push(`${t("tečné", "tangent", "tangenten")} ${v.tangent === "thin" ? t("tence", "thin", "dünn") : t("ne", "no", "nein")}`);
    if (v.hatch) p.push(`${t("šrafy", "hatch", "schraffur")}${v.hatch.angle !== undefined ? ` ${t("úhel", "angle", "winkel")} ${n(v.hatch.angle)}` : ""}${v.hatch.step !== undefined ? ` ${t("rozteč", "spacing", "abstand")} ${n(v.hatch.step)}` : ""}`);
    if (p.length) add(k, p.join(" "));
  }
  const i = o.isoView;
  if (i) {
    const p = i.up ? undefined : isoPresetOf(i.dir);
    const w = [...(i.dir ? [`${t("směr", "direction", "richtung")} ${p ? p.words[li] : i.dir.map(n).join(" ")}`] : []), ...(i.up ? [`${t("nahoru", "up", "oben")} ${i.up.map(n).join(" ")}`] : []), ...(i.rot ? [`${t("otočit", "rotate", "drehen")} ${n(i.rot)}`] : []), ...(i.style ? [`${t("styl", "style", "stil")} ${{ edges: t("hrany", "edges", "kanten"), hidden: t("skryté", "hidden", "verdeckt"), shaded: t("stínovaný", "shaded", "schattiert") }[i.style]}`] : [])];
    if (i.explode) w.push(`${t("rozložit", "explode", "explodieren")} ${n(i.explode.pct)}${i.explode.axis ? ` ${t("osa", "axis", "achse")} ${i.explode.axis}` : ""}`);
    if (w.length) add("iso", w.join(" "));
  }
  if (o.section?.flip) add("section", t("otočit", "flip", "umkehren"));
  return out;
}
