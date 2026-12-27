/**
 * Vlna 27 (VM27-02 až VM27-05): textové nastavení jednoho pohledu listu – totéž, co nabízí okno pohledu ve výkresu.
 *  - `výkres pohled <přední|…|iso|řez|B> měřítko 1:5|auto` · `posun dx dy` (mm listu, y nahoru) · `výřez x1 y1 x2 y2|ne`
 *  - `výkres pohled iso směr přední-pravý-horní|dx dy dz [nahoru ux uy uz]` · `otočit 90` · `styl hrany|skryté|stínovaný`
 *  - `výkres pohled promítnout přední vpravo|vlevo|nahoru|dolů`
 *  - `výkres pohled B otočit` / `výkres pohled řez otočit` – pohled z druhé strany
 */
import { camOf, scaleLabel, type DrawingOptions, type DrawingResult, type ViewKey } from "../drawing";
import { agentToView, findView } from "../drawing-marks";
import { tr } from "../i18n";
import type { DrawingDoc, Vec3 } from "../types";
import type { ViewSetCmd } from "./view-cmd-parse";
import { ISO_PRESETS, isoPresetOf, projectedView, rect4, type IsoOpt, type ViewOpt } from "./view-geom";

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
export function withIso(o: Partial<DrawingOptions>, patch: Partial<IsoOpt>): Partial<DrawingOptions> {
  const n: IsoOpt = { ...(o.isoView ?? {}), ...patch };
  if (patch.dir && !patch.up) delete n.up;
  if (n.dir && !n.up && isoPresetOf(n.dir)?.id === "pph") delete n.dir;
  if (!n.rot) delete n.rot;
  if (n.style === "edges") delete n.style;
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
const HV: ViewKey[] = ["front", "top", "left", "right", "back", "bottom"];
/** pohled, který vznikne promítnutím z `from` (klíč), nebo null */
export function projectFrom(o: Partial<DrawingOptions>, cam: { d: Vec3; x: Vec3 }, to: "l" | "r" | "t" | "b"): ViewKey | null {
  const cams = Object.fromEntries(HV.map((k) => [k, camOf(k, o.rotation ?? 0)]));
  return projectedView(cam, to, o.projection ?? "E", cams) as ViewKey | null;
}

const NAMES: Record<string, string> = { front: "Zepředu", top: "Shora", left: "Zleva", right: "Zprava", back: "Zezadu", bottom: "Zdola", iso: "ISO", section: "Řez A–A" };
export const viewTitle = (k: string) => (NAMES[k] ? tr(NAMES[k]) : k.startsWith("aux:") ? tr("Pohled {0}", k.slice(4)) : k.startsWith("cut:") ? tr("Řez {0}–{0}", k.slice(4)) : k);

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
  const key = cmd.view;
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
    if (p.length) add(k, p.join(" "));
  }
  const i = o.isoView;
  if (i) {
    const p = i.up ? undefined : isoPresetOf(i.dir);
    const w = [...(i.dir ? [`${t("směr", "direction", "richtung")} ${p ? p.words[li] : i.dir.map(n).join(" ")}`] : []), ...(i.up ? [`${t("nahoru", "up", "oben")} ${i.up.map(n).join(" ")}`] : []), ...(i.rot ? [`${t("otočit", "rotate", "drehen")} ${n(i.rot)}`] : []), ...(i.style ? [`${t("styl", "style", "stil")} ${{ edges: t("hrany", "edges", "kanten"), hidden: t("skryté", "hidden", "verdeckt"), shaded: t("stínovaný", "shaded", "schattiert") }[i.style]}`] : [])];
    if (w.length) add("iso", w.join(" "));
  }
  if (o.section?.flip) add("section", t("otočit", "flip", "umkehren"));
  return out;
}
