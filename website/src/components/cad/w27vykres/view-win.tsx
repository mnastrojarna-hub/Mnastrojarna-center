"use client";
/** Nastavení pohledu po kliknutí na něj (vlna 27, VM27-02 až VM27-05): totéž co textové `výkres pohled <pohled> …`. */
import { scaleLabel, type DrawingOptions, type DrawingResult, type ViewKey } from "@/cad/drawing";
import { tr } from "@/cad/i18n";
import type { Vec2, Vec3 } from "@/cad/types";
import { dropViewOpt, hasHatch, projectFrom, viewTitle, withCutForm, withCutShift, withEdges, withEdgesAll, withFlip, withIso, withViewOpt } from "@/cad/w27vykres/view-cmd";
import { checkHatch } from "@/cad/w27vykres/view-cmd-parse";
import { EXPLODE_LIM } from "@/cad/w27vykres/explode";
import { ISO_PRESETS, isoCam, isoPresetOf, type IsoOpt, type IsoStyle } from "@/cad/w27vykres/view-geom";
import type { CadIconName } from "../cad-icons";
import { NumField } from "../w25gui18/num-field";
import { SheetScale } from "./bar";
import { Act, Field, SelWin, Tiles } from "./fields";

const HV: string[] = ["front", "top", "left", "right", "back", "bottom"];
const ICON: Record<string, CadIconName> = { front: "front", top: "top", left: "left", right: "right", back: "back", bottom: "bottom", iso: "iso", section: "section" };
export const viewIcon = (k: string): CadIconName => ICON[k] ?? (k.startsWith("aux:") ? "vt-aux" : /^cut:S\d/.test(k) ? "vt-revolved" : k.startsWith("cut:") ? "vt-stepped" : k.startsWith("detail:") ? "detail" : "drawing");

/** Krychle v natočení ISO pohledu: co z ní bude vidět (šedá = shora / zdola, červená = přední strana). */
export function IsoCube({ o, size = 40, style }: { o: IsoOpt; size?: number; style?: IsoStyle }) {
  const cam = isoCam(o);
  const up: Vec3 = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  const P = (p: Vec3): Vec2 => [24 + 13 * (p[0] * cam.x[0] + p[1] * cam.x[1] + p[2] * cam.x[2]), 24 - 13 * (p[0] * up[0] + p[1] * up[1] + p[2] * up[2])];
  const faces = [0, 1, 2].flatMap((k) =>
    [1, -1].map((s) => {
      const n: Vec3 = [0, 0, 0];
      n[k] = s;
      const [a, b] = [(k + 1) % 3, (k + 2) % 3];
      const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => {
        const p: Vec3 = [0, 0, 0];
        p[k] = s;
        p[a] = u;
        p[b] = v;
        return P(p).map((x) => Math.round(x * 100) / 100).join(",");
      });
      return { pts: pts.join(" "), front: n[0] * cam.d[0] + n[1] * cam.d[1] + n[2] * cam.d[2] > 1e-6, fill: k === 1 && s === -1 ? "#e03930" : k === 2 ? "#d9d5d6" : "#8f8b8d" };
    }),
  );
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      {style === "hidden" && faces.filter((f) => !f.front).map((f) => <polygon key={f.pts} points={f.pts} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 2" opacity=".7" />)}
      {faces.filter((f) => f.front).map((f) => <polygon key={f.pts} points={f.pts} fill={style === "edges" || style === "hidden" ? "none" : f.fill} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />)}
    </svg>
  );
}

/** náhled hran dílu se zaoblením: obrys, skrytá díra a tečné hrany zaoblení */
function EdgeDraw({ hidden, tangent }: { hidden?: boolean; tangent?: "full" | "thin" | "off" }) {
  return (
    <svg viewBox="0 0 48 32" width={44} height={30} aria-hidden fill="none" stroke="currentColor">
      <path d="M4 28V13a9 9 0 0 1 9-9h22a9 9 0 0 1 9 9v15z" strokeWidth="2" />
      {hidden && <path d="M20 4v24M28 4v24" strokeWidth="1.2" strokeDasharray="4 2.5" />}
      {tangent && tangent !== "off" && (tangent === "full" ? <path d="M4 13h40" strokeWidth="2" /> : <path d="M7 13h34" strokeWidth=".9" />)}
    </svg>
  );
}

/** náhled druhu řezu na hřídeli s drážkou: celý řez, průřez vedle pohledu, průřez v pohledu */
function CutDraw({ form }: { form?: "removed" | "revolved" }) {
  const [x, y] = form === "revolved" ? [22, 12] : [22, 21];
  return (
    <svg viewBox="0 0 44 32" width={44} height={32} aria-hidden fill="none" stroke="currentColor">
      <path d={form === "revolved" ? "M3 4h38v16H3z" : "M3 2h38v7H3z"} strokeWidth="1.6" />
      <path d={form === "revolved" ? "M22 1v22" : "M22 0v11"} strokeWidth="1" stroke="#e03930" strokeDasharray="4 1.5 1 1.5" />
      {form ? <circle cx={x} cy={y} r="8" strokeWidth={form === "revolved" ? 1 : 1.6} fill="rgba(224,57,48,.12)" /> : <path d="M13 13h18v17H13z" strokeWidth="1.6" />}
      <path d={form ? `M${x - 6} ${y + 3}l9 -9M${x - 3} ${y + 6}l9 -9` : "M14 24l11 -11M18 29l12 -12"} strokeWidth=".9" stroke="#e03930" />
      {!form && <path d="M13 26h18" strokeWidth="1.2" />}
    </svg>
  );
}

type Props = {
  k: string;
  narrow: boolean;
  opts: DrawingOptions;
  res: DrawingResult;
  /** změna voleb listu (sloučí se a list se přepočítá) */
  patch: (p: Partial<DrawingOptions>) => void;
  onClose: () => void;
  /** nástroj na listu (výřez, pomocný pohled…) */
  onTool: (t: "crop" | "aux" | "break" | "bo1") => void;
  onSelect: (k: string) => void;
  /** směr pohledu 3D okna (od středu k pozorovateli) */
  camera3d: () => Vec3 | null;
  flash: (m: string) => void;
};
export function ViewWin({ k, narrow, opts, res, patch, onClose, onTool, onSelect, camera3d, flash }: Props) {
  const vo = opts.viewOpts?.[k] ?? {};
  const v = res.views.find((x) => x.key === k);
  const d = k.startsWith("detail:") ? opts.details?.find((x) => x.id === k.slice(7)) : undefined;
  const iso = k === "iso";
  const name = d ? tr("Detail {0}", d.label) : iso ? tr("ISO pohled") : viewTitle(k);
  const move = (dx: number, dy: number) => {
    if (d) {
      const at = res.details?.find((x) => x.id === d.id);
      if (at) patch({ details: opts.details!.map((x) => (x.id === d.id ? { ...x, at: [at.x + dx, at.y + dy] } : x)) });
      return;
    }
    const m = vo.move ?? [0, 0];
    patch(withViewOpt(opts, k, { move: [m[0] + dx, m[1] + dy] }));
  };
  const cut = k.startsWith("cut:") ? opts.cuts?.find((c) => c.label === k.slice(4)) : undefined;
  const aux = k.startsWith("aux:") ? opts.aux?.find((c) => c.label === k.slice(4)) : undefined;
  const flipped = k === "section" ? !!opts.section?.flip : !!(cut ?? aux)?.flip;
  const project = (to: "l" | "r" | "t" | "b") => {
    const key = v?.cam ? projectFrom(opts, v.cam, to) : null;
    if (!key) return flash(tr("Tímto směrem základní pohled nevznikne – použijte Pomocný pohled."));
    if (!opts.views[key]) patch({ views: { ...opts.views, [key]: true } });
    onSelect(key);
  };
  const hide = () => {
    if (d) patch({ details: opts.details!.filter((x) => x.id !== d.id) });
    else if (k === "section") patch({ section: null, sectionIn: undefined });
    else if (cut) patch({ cuts: opts.cuts!.filter((c) => c !== cut), ...dropViewOpt(opts, k) });
    else if (aux) patch({ aux: opts.aux!.filter((c) => c !== aux), ...dropViewOpt(opts, k) });
    else patch({ views: { ...opts.views, [k]: false }, ...withViewOpt(opts, k, { scale: null, move: null, crop: null, hidden: null, tangent: null, hatch: null }) });
    onClose();
  };
  const hidden = vo.hidden ?? (k !== "section" && opts.hidden && (opts.hiddenInSections === true || (!cut && !opts.brokenOut?.some((b) => b.view === k))));
  const i = opts.isoView;
  // přímý řez rovnoběžný s osou pohledu: místo řezu jde zadat číslem (0 = svislá čára, X; 1 = vodorovná, Y)
  const cutAxis = !cut ? null : Math.abs(cut.pts[0][0] - cut.pts[1][0]) < 1e-6 ? 0 : Math.abs(cut.pts[0][1] - cut.pts[1][1]) < 1e-6 ? 1 : null;
  const pv = cut && res.views.find((x) => x.key === cut.parent);
  const cutLim = !pv ? {} : cutAxis ? { min: -(pv.y0 + pv.h), max: -pv.y0 } : { min: pv.x0, max: pv.x0 + pv.w };
  const parts = res.extraViews?.find((x) => x.key === k)?.parts;
  const shown = d ? d.scale : iso ? undefined : v?.s;
  return (
    <SelWin title={name} icon={viewIcon(k)} onClose={onClose} data={k} narrow={narrow}>
      {iso && (
        <>
          <Field label={tr("Odkud se díváme")} stack>
            <Tiles data="iso-dir" cols={4} value={i?.up ? null : (isoPresetOf(i?.dir)?.id ?? null)} onChange={(id) => patch(withIso(opts, { dir: ISO_PRESETS.find((x) => x.id === id)!.dir }))} list={ISO_PRESETS.map((x) => ({ v: x.id, l: tr(x.label), draw: <IsoCube o={{ dir: x.dir, rot: i?.rot }} /> }))} />
          </Field>
          <Act
            data="iso-3d"
            icon="iso"
            onClick={() => {
              const c = camera3d();
              if (!c) return flash(tr("3D okno není k dispozici – vyberte natočení obrázkem."));
              patch(withIso(opts, { dir: c }));
            }}
          >
            {tr("Převzít natočení z 3D okna")}
          </Act>
          <Field label={tr("Otočit na listu")}>
            <span className="flex items-center gap-1">
              <button type="button" data-dw-act="rot-" className="cad-okno-btn" aria-label={tr("Otočit o 90° doleva")} onClick={() => patch(withIso(opts, { rot: ((i?.rot ?? 0) + 270) % 360 }))}>↺</button>
              <NumField data-dw-num="rot" aria-label={tr("Otočení na listu [°]")} className="cad-dw-pole w-16" value={i?.rot ?? 0} live={false} onValue={(n) => patch(withIso(opts, { rot: ((n % 360) + 360) % 360 }))} />
              <button type="button" data-dw-act="rot+" className="cad-okno-btn" aria-label={tr("Otočit o 90° doprava")} onClick={() => patch(withIso(opts, { rot: ((i?.rot ?? 0) + 90) % 360 }))}>↻</button>
            </span>
          </Field>
          <Field label={tr("Vzhled")} stack>
            <Tiles<IsoStyle> data="iso-style" value={i?.style ?? "edges"} onChange={(s) => patch(withIso(opts, { style: s }))} list={(["edges", "shaded", "hidden"] as IsoStyle[]).map((s) => ({ v: s, l: s === "edges" ? tr("Hrany") : s === "shaded" ? tr("Stínovaný") : tr("Skryté hrany"), draw: <IsoCube o={{ dir: i?.dir, up: i?.up, rot: i?.rot }} style={s} /> }))} />
          </Field>
        </>
      )}
      {iso && !!res.asmParts && (
        <>
          <Field label={tr("Sestava")} stack>
            <Tiles<"off" | "on">
              data="explode"
              value={i?.explode ? "on" : "off"}
              onChange={(s) => patch(withIso(opts, { explode: s === "on" ? (i?.explode ?? { pct: 100 }) : undefined }))}
              list={[{ v: "off", l: tr("Složená"), icon: "asm" }, { v: "on", l: tr("Rozložená"), icon: "explodeAsm", hint: tr("díly odsunuté po ose montáže, s pozicemi") }]}
            />
          </Field>
          {i?.explode && (
            <>
              <Field label={tr("Mezery mezi díly [%]")}>
                <NumField data-dw-num="explode" aria-label={tr("Mezery mezi díly [%]")} min={EXPLODE_LIM.min} max={EXPLODE_LIM.max} className="cad-dw-pole w-20" value={i.explode.pct} live={false} onValue={(pct) => patch(withIso(opts, { explode: { ...i.explode!, pct } }))} />
              </Field>
              <Field label={tr("Směr rozložení")} stack>
                <Tiles<"auto" | "X" | "Y" | "Z"> data="explode-axis" cols={4} value={i.explode.axis ?? "auto"} onChange={(a) => patch(withIso(opts, { explode: { pct: i.explode!.pct, ...(a === "auto" ? {} : { axis: a }) } }))} list={[{ v: "auto", l: tr("Sám"), hint: tr("podle toho, jak do sebe díly zapadají") }, { v: "X", l: "X" }, { v: "Y", l: "Y" }, { v: "Z", l: "Z" }]} />
              </Field>
            </>
          )}
        </>
      )}
      {k === "section" && opts.section && (
        <>
          <Field label={tr("Druh řezu")} stack>
            <Tiles data="sec-kind" value={opts.section.kind ?? "full"} onChange={(kind) => patch({ section: { ...opts.section!, kind } })} list={[{ v: "full", l: tr("Celý řez"), icon: "section" }, { v: "half", l: tr("Poloviční řez"), icon: "dw-half" }]} />
          </Field>
          <Field label={tr("Poloha roviny [mm]")}>
            <NumField data-dw-num="sec-offset" aria-label={tr("Poloha roviny [mm]")} className="cad-dw-pole w-24" value={opts.section.offset} live={false} onValue={(n) => patch({ section: { ...opts.section!, offset: n } })} />
          </Field>
        </>
      )}
      {cut?.kind === "stepped" && cut.pts.length === 2 && (
        <>
          <Field label={tr("Co se nakreslí")} stack>
            <Tiles<"cut" | "removed" | "revolved">
              data="cut-form"
              cols={3}
              value={cut.form ?? "cut"}
              onChange={(f) => {
                const n = withCutForm(opts, cut.label, f);
                if (!n) return;
                patch(n.patch);
                if (n.key !== k) onSelect(n.key);
              }}
              list={[{ v: "cut", l: tr("Celý řez"), draw: <CutDraw /> }, { v: "removed", l: tr("Průřez vedle"), draw: <CutDraw form="removed" /> }, { v: "revolved", l: tr("Průřez v pohledu"), draw: <CutDraw form="revolved" /> }]}
            />
          </Field>
          {cutAxis !== null && (
            <Field label={cutAxis ? tr("Místo řezu Y [mm]") : tr("Místo řezu X [mm]")}>
              <NumField data-dw-num="cut-at" {...cutLim} aria-label={cutAxis ? tr("Místo řezu Y [mm]") : tr("Místo řezu X [mm]")} className="cad-dw-pole w-24" value={cutAxis ? -cut.pts[0][1] : cut.pts[0][0]} live={false} onValue={(n) => patch(withCutShift(opts, cut.label, cutAxis ? [0, -n - cut.pts[0][1]] : [n - cut.pts[0][0], 0]))} />
            </Field>
          )}
          {cut.form && (parts ?? 1) > 1 && (
            <p data-dw-parts role="note" className="cad-tise">{tr("Průřez se rozpadl na {0} části – podle ISO 128-3 tu patří celý řez.", parts!)}</p>
          )}
        </>
      )}
      {cut?.form !== "revolved" && <Field label={tr("Měřítko")}>
        <SheetScale
          data="view"
          label={tr("Měřítko pohledu")}
          auto={d ? tr("2× větší než list") : tr("Jako list")}
          value={d ? d.scale : (vo.scale ?? "auto")}
          onChange={(s) => (d ? patch({ details: opts.details!.map((x) => (x.id === d.id ? { ...x, scale: s === "auto" ? res.scaleValue * 2 : s, at: undefined } : x)) }) : patch(withViewOpt(opts, k, { scale: s === "auto" ? null : s })))}
        />
        {shown !== undefined && <span className="cad-tise">{scaleLabel(shown)}</span>}
      </Field>}
      {HV.includes(k) && (
        <Field label={tr("Promítnout další pohled")} stack>
          <span className="flex gap-1" data-dw-project>
            {([["l", "←", tr("Promítnout vlevo")], ["r", "→", tr("Promítnout vpravo")], ["t", "↑", tr("Promítnout nahoru")], ["b", "↓", tr("Promítnout dolů")]] as const).map(([to, t, l]) => (
              <button key={to} type="button" data-to={to} title={l} aria-label={l} onClick={() => project(to)} className="cad-dw-sipka">
                {t}
              </button>
            ))}
          </span>
        </Field>
      )}
      {!d && !cut?.form && (
        <>
          {!iso && (
            <Field label={tr("Skryté hrany")} stack>
              <Tiles data="view-hidden" cols={2} value={hidden ? "on" : "off"} onChange={(x) => patch(withEdges(opts, k, { hidden: x === "on" }))} list={[{ v: "on", l: tr("Čárkovaně"), draw: <EdgeDraw hidden /> }, { v: "off", l: tr("Nekreslit"), draw: <EdgeDraw /> }]} />
            </Field>
          )}
          <Field label={tr("Tečné hrany (přechody zaoblení)")} stack>
            <Tiles<"full" | "thin" | "off">
              data="view-tangent"
              cols={3}
              value={vo.tangent ?? "full"}
              onChange={(x) => patch(withEdges(opts, k, { tangent: x }))}
              list={[{ v: "full", l: tr("Jako obrys"), draw: <EdgeDraw tangent="full" /> }, { v: "thin", l: tr("Tence"), draw: <EdgeDraw tangent="thin" /> }, { v: "off", l: tr("Nekreslit"), draw: <EdgeDraw tangent="off" /> }]}
            />
          </Field>
          <Act
            data="edges-all"
            icon="drawing"
            onClick={() => {
              const keys = [...res.views.map((x) => x.key), ...(opts.views.iso ? ["iso"] : [])];
              // vzhled ISO pohledu má vlastní volbu – skryté hrany ostatních pohledů se do něj nepřenášejí
              patch({ ...withEdgesAll(opts, keys, { ...(iso ? {} : { hidden }), tangent: vo.tangent ?? "full" }), isoView: opts.isoView });
            }}
          >
            {tr("Hrany stejně ve všech pohledech")}
          </Act>
        </>
      )}
      {hasHatch(opts, k) && (
        <Field label={tr("Šrafy: úhel [°] a rozteč [mm]")} stack>
          <span className="flex items-center gap-1">
            <NumField data-dw-num="hatch-angle" aria-label={tr("Úhel šraf [°]")} className="cad-dw-pole w-20" value={vo.hatch?.angle ?? 135} live={false} onValue={(angle) => patch(withViewOpt(opts, k, { hatch: checkHatch({ ...vo.hatch, angle }) }))} />
            <NumField data-dw-num="hatch-step" aria-label={tr("Rozteč šraf [mm]")} min={0.7} max={20} className="cad-dw-pole w-20" value={vo.hatch?.step ?? 2.5} live={false} onValue={(step) => patch(withViewOpt(opts, k, { hatch: checkHatch({ ...vo.hatch, step }) }))} />
            {vo.hatch ? (
              <button type="button" data-dw-act="hatch-auto" onClick={() => patch(withViewOpt(opts, k, { hatch: null }))} className="cad-dw-sipka flex-1">
                {tr("Podle listu")}
              </button>
            ) : (
              <span className="cad-tise">{tr("podle listu")}</span>
            )}
          </span>
        </Field>
      )}
      {cut?.form === "revolved" ? (
        <p className="cad-tise">{tr("Průřez jde po pohledu i táhnout.")}</p>
      ) : (
      <Field label={tr("Posunout (nebo táhněte pohled na listu)")} stack>
        <span className="flex gap-1" data-dw-move>
          {([[-5, 0, "←"], [5, 0, "→"], [0, -5, "↑"], [0, 5, "↓"]] as const).map(([x, y, t]) => (
            <button key={t} type="button" data-by={`${x} ${y}`} aria-label={tr("Posunout pohled o 5 mm {0}", t)} onClick={() => move(x, y)} className="cad-dw-sipka">
              {t}
            </button>
          ))}
          {(vo.move || d?.at) && (
            <button type="button" data-by="0" onClick={() => (d ? patch({ details: opts.details!.map((x) => (x.id === d.id ? { ...x, at: undefined } : x)) }) : patch(withViewOpt(opts, k, { move: null })))} className="cad-dw-sipka flex-[2]">
              {tr("Zpět na místo")}
            </button>
          )}
        </span>
      </Field>
      )}
      <div className="cad-dw-akce-rada">
        {HV.includes(k) &&
          (vo.crop ? (
            <Act data="crop-off" icon="dw-crop" onClick={() => patch(withViewOpt(opts, k, { crop: null }))}>
              {tr("Celý pohled")}
            </Act>
          ) : (
            <Act data="crop" icon="dw-crop" onClick={() => onTool("crop")}>
              {tr("Jen výřez")}
            </Act>
          ))}
        {HV.includes(k) && (
          <Act data="aux" icon="vt-aux" onClick={() => onTool("aux")}>
            {tr("Pomocný pohled z hrany")}
          </Act>
        )}
        {(k === "section" || (cut && cut.form !== "revolved") || aux) && (
          <Act
            data="flip"
            icon="mirror"
            onClick={() => {
              const p = withFlip(opts, k);
              if (p) patch(p);
            }}
          >
            {flipped ? tr("Zpět na původní stranu") : tr("Pohled z druhé strany")}
          </Act>
        )}
        {k !== "front" && (
          <Act data="remove" icon="trash" danger onClick={hide}>
            {tr("Odebrat z listu")}
          </Act>
        )}
      </div>
    </SelWin>
  );
}
export type { ViewKey };
