"use client";
/**
 * Nastavení kóty nebo značky po kliknutí na ni (vlna 27, VM27-06, VM27-07). Každá změna jde stejnou cestou jako
 * `výkres upravit a3 …` (patchAnn), tolerance stejně jako `výkres tolerance`.
 */
import { dimLabel, type DimAnn, type DrawingResult } from "@/cad/drawing";
import { dimRoleOf, dimValue, patchAnn } from "@/cad/drawing-marks";
import type { AnnPatch } from "@/cad/agent-drawing";
import { dimTolOf, parseDimTol as parse } from "@/cad/dim-tol";
import { SYMBOL_TYPES, symbolData, weldSymbolGeometry, type SymbolData } from "@/cad/ext/weld-symbol";
import { tr } from "@/cad/i18n";
import type { DrawingAnnotation, GdtSymbol } from "@/cad/types";
import { datumCells, dimFrame, edgeMark, LAYS, ringText, roughMark, type Marks, type RoughSym } from "@/cad/w27znacky/kresba";
import { edgeOf } from "@/cad/w27znacky/slova";
import type { CadIconName } from "../cad-icons";
import { withDimTol } from "../drawing-views-panel";
import { NumField } from "../w25gui18/num-field";
import { Act, Field, SelWin, TextField, Tiles } from "./fields";
import { TolEdit } from "./tol-edit";

/** pořadí nabídky charakteristik (ISO 1101): tvar, směr, poloha, házení */
export const GDT_TILES: { v: GdtSymbol; icon: CadIconName; l: string }[] = [
  { v: "straight", icon: "gdt-u", l: tr("Přímost") },
  { v: "flat", icon: "gdt-c", l: tr("Rovinnost") },
  { v: "circ", icon: "gdt-e", l: tr("Kruhovitost") },
  { v: "cyl", icon: "gdt-g", l: tr("Válcovitost") },
  { v: "line", icon: "gdt-k", l: tr("Tvar čáry") },
  { v: "prof", icon: "gdt-d", l: tr("Tvar plochy") },
  { v: "par", icon: "gdt-f", l: tr("Rovnoběžnost") },
  { v: "perp", icon: "gdt-b", l: tr("Kolmost") },
  { v: "angle", icon: "gdt-a", l: tr("Sklon") },
  { v: "pos", icon: "gdt-j", l: tr("Poloha") },
  { v: "conc", icon: "gdt-r", l: tr("Souosost") },
  { v: "sym", icon: "gdt-i", l: tr("Souměrnost") },
  { v: "runout", icon: "gdt-h", l: tr("Házení") },
  { v: "truns", icon: "gdt-t", l: tr("Celkové házení") },
];
const RA = ["Ra 0,4", "Ra 0,8", "Ra 1,6", "Ra 3,2", "Ra 6,3", "Ra 12,5"];
const PROCS = [tr("broušeno"), tr("frézováno"), tr("soustruženo"), tr("leštěno"), tr("lapováno"), tr("vystružováno")];

/** náhled značky ze stejné kresby, jaká jde na výkres */
export function MarkPic({ m, box }: { m: Marks; box: [number, number, number, number] }) {
  return (
    <svg viewBox={box.join(" ")} className={box[2] < 20 ? "h-full w-full" : "h-14 w-full"} aria-hidden>
      {m.lines.map((l, i) => (
        <polyline key={i} points={l.pts.map((p) => p.join(",")).join(" ")} fill={l.fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth=".4" />
      ))}
      {m.texts.map((t, i) => (
        <text key={i} x={t.x} y={t.y} fontSize={t.size} textAnchor={t.anchor} fontWeight={t.bold ? 700 : 400} fill="currentColor">
          {t.s}
        </text>
      ))}
    </svg>
  );
}

type Props = {
  a: DrawingAnnotation;
  id: string;
  narrow: boolean;
  res: DrawingResult;
  /** přepíše poznámku (rozmístění okolních kót zařídí volající) */
  onChange: (next: DrawingAnnotation) => void;
  onDelete: () => void;
  onClose: () => void;
  onValue?: () => void;
  onShow3d?: () => void;
};
const TITLE: Record<DrawingAnnotation["type"], [string, CadIconName]> = {
  dim: [tr("Kóta"), "dimension"],
  callout: [tr("Popis díry"), "leader"],
  note: [tr("Poznámka"), "leader"],
  roughness: [tr("Drsnost"), "roughness"],
  gdt: [tr("Geometrická tolerance"), "gdt"],
  datum: [tr("Základna"), "datumFeature"],
  text: [tr("Text"), "text-line"],
  centerline: [tr("Osa"), "center-mark"],
};

export function AnnWin({ a, id, narrow, res, onChange, onDelete, onClose, onValue, onShow3d }: Props) {
  const patch = (p: AnnPatch) => onChange(patchAnn(a, p));
  const mark = a.type === "note" && a.weld ? tr("Značka svaru") : a.type === "note" && a.edge ? tr("Stav hrany") : null;
  const [title, icon] = TITLE[a.type];
  return (
    <SelWin title={`${mark ?? title} ${id}`} icon={a.type === "note" && a.weld ? "weld-symbol" : a.type === "note" && a.edge ? "dw-edge" : icon} onClose={onClose} data={a.type === "note" && a.weld ? "weld" : a.type === "note" && a.edge ? "edge" : a.type} narrow={narrow}>
      {a.type === "dim" && <DimFields a={a} res={res} patch={patch} onChange={onChange} onValue={onValue} />}
      {a.type === "callout" && <TolEdit tol={dimTolText(a)} nominal={calloutSize(a)} hole onChange={(t) => onChange(withDimTol(a, t))} />}
      {a.type === "roughness" && <RoughFields a={a} patch={patch} />}
      {a.type === "gdt" && <GdtFields a={a} patch={patch} />}
      {a.type === "datum" && (
        <Field label={tr("Písmeno základny")}>
          <TextField data="datum" label={tr("Písmeno základny")} value={a.label} onCommit={(t) => /^[a-z]{1,2}$/i.test(t.trim()) && patch({ datum: t.trim().toUpperCase() })} />
        </Field>
      )}
      {a.type === "note" && a.weld && <WeldFields w={a.weld} patch={patch} />}
      {a.type === "note" && a.edge && (
        <>
          <MarkPic m={edgeMark(a.edge)} box={[-4, -9, 24, 12]} />
          <Tiles data="edge" cols={3} value={a.edge} onChange={(value) => patch({ value })} list={[["−0,3", tr("úběr do 0,3")], ["−0,5", tr("úběr do 0,5")], ["±0,05", tr("ostrá hrana")], ["+0,3", tr("otřep do 0,3")], ["−0,1 −0,5", tr("úběr 0,1 až 0,5")], ["+0,2", tr("přechod do 0,2")]].map(([v, hint]) => ({ v, l: v, hint, draw: <small>{hint}</small> }))} />
          <Field label={tr("Vlastní hodnota [mm]")}>
            <TextField
              data="edge"
              label={tr("Vlastní hodnota [mm]")}
              value={a.edge}
              onCommit={(t) => {
                try {
                  patch({ value: edgeOf(t) });
                } catch {
                  /* neplatný zápis: pole se vrátí na platnou hodnotu */
                }
              }}
            />
          </Field>
        </>
      )}
      {((a.type === "note" && !a.weld && !a.edge) || a.type === "text") && (
        <Field label={tr("Text")} stack>
          <TextField data="note" label={tr("Text")} value={a.text} onCommit={(t) => t.trim() && patch({ text: t })} />
        </Field>
      )}
      {a.type === "text" && (
        <Field label={tr("Výška písma [mm]")}>
          <NumField data-dw-num="height" aria-label={tr("Výška písma [mm]")} className="cad-dw-pole w-20" value={a.size} live={false} onValue={(n) => n > 0 && patch({ height: n })} />
        </Field>
      )}
      <div className="cad-dw-akce-rada">
        {onShow3d && (
          <Act data="show3d" icon="iso" onClick={onShow3d}>
            {tr("Ukázat v modelu")}
          </Act>
        )}
        <Act data="delete" icon="trash" danger onClick={onDelete}>
          {tr("Smazat")}
        </Act>
      </div>
    </SelWin>
  );
}
const dimTolText = (a: Extract<DrawingAnnotation, { type: "callout" }>) => (a.tol?.trim() ? parse(a.tol) : null);
const calloutSize = (a: Extract<DrawingAnnotation, { type: "callout" }>) => Number(/Ø(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "")?.[1]?.replace(",", ".") ?? 0);

function DimFields({ a, res, patch, onChange, onValue }: { a: DimAnn; res: DrawingResult; patch: (p: AnnPatch) => void; onChange: (n: DrawingAnnotation) => void; onValue?: () => void }) {
  const value = dimValue(res.views, a);
  const role = dimRoleOf(a);
  const tol = dimTolOf(a);
  const text = dimLabel({ ...a, prefix: a.prefix?.replace("(", ""), suffix: a.suffix?.replace(")", "") }, value);
  return (
    <>
      <div className="flex items-center gap-2">
        <strong data-dw-dim-text className="cad-dw-hodnota">{dimLabel(a, value)}</strong>
        {onValue && (
          <Act data="value" icon="edit" onClick={onValue}>
            {tr("Změnit rozměr")}
          </Act>
        )}
      </div>
      <Tiles
        data="role"
        cols={4}
        value={role}
        onChange={(r) => patch({ role: r })}
        list={(
          [
            ["none", tr("Běžná"), tr("Běžná (funkční) kóta")],
            ["basic", tr("Teoretická"), tr("Teoreticky přesný rozměr v rámečku, bez tolerance (ISO 1101)")],
            ["check", tr("Kontrolní"), tr("Kontrolní rozměr v oválu – měří se vždy")],
            ["aux", tr("Pomocná"), tr("Pomocný rozměr v závorce – nevyrábí se podle něj")],
          ] as const
        ).map(([v, l, hint]) => ({ v, l, hint, draw: <RolePic role={v} /> }))}
      />
      {role !== "basic" && a.kind !== "angle" && (
        <Field label={tr("Tolerance")} stack>
          <TolEdit tol={tol && tol.src !== "text" ? tol.tol : null} nominal={value} hole={null} onChange={(t) => onChange(withDimTol(a, t))} />
        </Field>
      )}
      <Field label={tr("Desetinná místa")} stack>
        <Tiles data="places" cols={5} value={a.places == null ? "auto" : String(a.places)} onChange={(v) => patch({ places: v === "auto" ? null : Number(v) })} list={["auto", "0", "1", "2", "3"].map((v) => ({ v, l: v === "auto" ? tr("Podle hodnoty") : v }))} />
      </Field>
      <Field label={tr("Před hodnotou")}>
        <TextField data="prefix" label={tr("Před hodnotou")} value={a.prefix?.replace("(", "") ?? ""} placeholder="4× " onCommit={(t) => patch({ prefix: role === "aux" ? `(${t}` : t })} />
      </Field>
      <Field label={tr("Za hodnotou")}>
        <TextField data="suffix" label={tr("Za hodnotou")} value={a.suffix?.replace(")", "") ?? ""} onCommit={(t) => patch({ suffix: role === "aux" ? `${t})` : t })} />
      </Field>
      <Field label={tr("Vlastní text místo hodnoty")}>
        <TextField data="text" label={tr("Vlastní text místo hodnoty")} value={a.text ?? ""} placeholder={text} onCommit={(t) => patch({ text: t })} />
      </Field>
    </>
  );
}
function RolePic({ role }: { role: "none" | "basic" | "check" | "aux" }) {
  const t = { x: 24, y: 20, size: 12, anchor: "middle" };
  return (
    <svg viewBox="0 0 48 32" className="h-8 w-12" aria-hidden>
      <text x="24" y="20" fontSize="12" textAnchor="middle" fill="currentColor" fontWeight="600">
        {role === "aux" ? "(25)" : "25"}
      </text>
      {(role === "basic" || role === "check") && <polyline points={dimFrame({ ...t }, 18, role).map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.2" />}
    </svg>
  );
}
function RoughFields({ a, patch }: { a: Extract<DrawingAnnotation, { type: "roughness" }>; patch: (p: AnnPatch) => void }) {
  return (
    <>
      <MarkPic m={roughMark(a)} box={[-6, -15, 34, 18]} />
      <Tiles
        data="rough-mat"
        cols={3}
        value={a.mat ?? "any"}
        onChange={(m) => patch({ mat: m === "any" ? null : m })}
        list={[
          { v: "any", l: tr("Libovolně"), icon: "rough-basic", hint: tr("Povrch jakýmkoli způsobem") },
          { v: "remove", l: tr("S úběrem"), icon: "rough-removal", hint: tr("Úběr materiálu je předepsaný (obrábění)") },
          { v: "none", l: tr("Bez úběru"), icon: "rough-noremoval", hint: tr("Úběr materiálu není dovolen") },
        ]}
      />
      <Tiles data="rough-ra" cols={3} value={a.ra} onChange={(text) => patch({ text })} list={RA.map((v) => ({ v, l: v }))} />
      <Field label={tr("Jiná hodnota")}>
        <TextField data="ra" label={tr("Jiná hodnota")} value={a.ra} placeholder="Rz 25" onCommit={(t) => t.trim() && patch({ text: /^\d/.test(t.trim()) ? `Ra ${t.trim()}` : t.trim() })} />
      </Field>
      <Field label={tr("Způsob výroby")}>
        <TextField data="proc" label={tr("Způsob výroby")} value={a.proc ?? ""} list={PROCS} onCommit={(proc) => patch({ proc })} />
      </Field>
      <Field label={tr("Směr stop po obrábění")} stack>
        <Tiles data="rough-lay" cols={8} value={a.lay ?? "ne"} onChange={(v) => patch({ lay: v === "ne" ? "" : (v as RoughSym["lay"]) })} list={["ne", ...LAYS].map((v) => ({ v, l: v === "ne" ? "–" : v, hint: LAY_HINT[v] }))} />
      </Field>
      <label className="cad-dw-zaskrt">
        <input type="checkbox" data-dw-check="around" checked={!!a.around} onChange={(e) => patch({ around: e.target.checked })} />
        {tr("Všechny plochy kolem obrysu")}
      </label>
    </>
  );
}
const LAY_HINT: Record<string, string> = { ne: tr("Bez údaje"), "=": tr("Rovnoběžně s hranou"), "⊥": tr("Kolmo k hraně"), X: tr("Zkříženě"), M: tr("Více směrů"), C: tr("Soustředně"), R: tr("Paprskovitě"), P: tr("Beze směru (body)") };

function GdtFields({ a, patch }: { a: Extract<DrawingAnnotation, { type: "gdt" }>; patch: (p: AnnPatch) => void }) {
  const m = /^(Ø?)([\d.,]*)(.*)$/.exec(a.value)!;
  const cells = datumCells(a.datum);
  const cell = (i: number, t: string) => {
    const l = [cells[0] ?? "", cells[1] ?? "", cells[2] ?? ""];
    l[i] = ringText(t.toUpperCase().replace(/\s/g, ""));
    patch({ datum: l.filter(Boolean).join("|") });
  };
  return (
    <>
      <Tiles data="gdt-sym" cols={5} value={a.symbol} onChange={(symbol) => patch({ symbol })} list={GDT_TILES} />
      <Field label={tr("Hodnota [mm]")}>
        <span className="flex items-center gap-1">
          <button type="button" data-dw-act="gdt-dia" aria-pressed={!!m[1]} title={tr("Válcové toleranční pole Ø")} onClick={() => patch({ value: `${m[1] ? "" : "Ø"}${m[2]}${m[3]}` })} className="cad-dw-znamenko">
            Ø
          </button>
          <TextField data="gdt-value" label={tr("Hodnota [mm]")} value={m[2]} onCommit={(t) => /^\d+(?:[.,]\d+)?$/.test(t.trim()) && patch({ value: `${m[1]}${t.trim().replace(".", ",")}${m[3]}` })} />
        </span>
      </Field>
      <Field label={tr("Doplněk")} stack>
        <Tiles
          data="gdt-mod"
          cols={6}
          value={m[3].trim() || "–"}
          onChange={(v) => patch({ value: `${m[1]}${m[2]}${v === "–" ? "" : v}` })}
          list={[["–", tr("Bez doplňku")], ["Ⓜ", tr("Maximum materiálu")], ["Ⓛ", tr("Minimum materiálu")], ["Ⓔ", tr("Obalová plocha")], ["Ⓕ", tr("Volný stav")], ["Ⓟ", tr("Promítnuté pole")]].map(([v, hint]) => ({ v, l: v, hint }))}
        />
      </Field>
      <Field label={tr("Základny (1., 2., 3.)")} stack>
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <TextField key={i} data={`gdt-d${i + 1}`} label={tr("Základna {0}", i + 1)} value={cells[i] ?? ""} placeholder={["A", "B", "C"][i]} onCommit={(t) => cell(i, t)} />
          ))}
        </span>
      </Field>
    </>
  );
}
/** značka svaru obrázkem: stejná kresba jako na listu */
const weldPic = (w: SymbolData): Marks => {
  const g = weldSymbolGeometry(w, [0, 0], [-5, 6]);
  return { lines: g.polys.map((l) => ({ pts: l.pts, ...(l.fill ? { fill: true as const } : {}) })), texts: g.texts.map((t) => ({ ...t, anchor: t.anchor === "middle" ? ("middle" as const) : undefined, bold: undefined })), w: 0 };
};
function WeldFields({ w, patch }: { w: SymbolData; patch: (p: AnnPatch) => void }) {
  const up = (p: Partial<SymbolData>) => patch({ weld: symbolData({ ...w, ...p } as Record<string, unknown>) });
  const num = (k: "size" | "length" | "count" | "pitch" | "angle" | "gap", l: string) => (
    <Field label={l}>
      <NumField data-dw-num={`weld-${k}`} aria-label={l} className="cad-dw-pole w-20" value={w[k] ?? 0} live={false} onValue={(n) => n >= 0 && up({ [k]: k === "count" ? Math.round(n) : n })} />
    </Field>
  );
  return (
    <>
      <MarkPic m={weldPic(w)} box={[-7, -8, 48, 16]} />
      <Tiles
        data="weld-kind"
        cols={4}
        value={w.kind}
        onChange={(kind) => up({ kind, prefix: undefined })}
        list={SYMBOL_TYPES.map((t) => ({ v: t.v, l: t.l, draw: <span className="block h-7 w-12"><MarkPic m={weldPic(symbolData({ kind: t.v, size: 0 }))} box={[6, -5, 14, 10]} /></span> }))}
      />
      {w.kind === "fillet" && <Tiles data="weld-prefix" cols={2} value={w.prefix ?? "a"} onChange={(prefix) => up({ prefix })} list={[{ v: "a", l: tr("a – výška svaru") }, { v: "z", l: tr("z – rameno svaru") }]} />}
      {num("size", tr("Velikost [mm]"))}
      {num("length", tr("Délka [mm], 0 = celá"))}
      {num("count", tr("Počet úseků"))}
      {num("pitch", tr("Rozteč úseků [mm]"))}
      {w.kind !== "fillet" && num("angle", tr("Úhel rozevření [°]"))}
      {w.kind !== "fillet" && num("gap", tr("Mezera [mm]"))}
      <Field label={tr("Metoda svařování")}>
        <TextField data="weld-process" label={tr("Metoda svařování")} value={w.process ?? ""} placeholder="135" onCommit={(process) => up({ process })} />
      </Field>
      {([["allAround", tr("Svar kolem dokola")], ["field", tr("Montážní svar")], ["otherSide", tr("Svar na druhé straně")], ["both", tr("Oboustranný")]] as const).map(([k, l]) => (
        <label key={k} className="cad-dw-zaskrt">
          <input type="checkbox" data-dw-check={`weld-${k}`} checked={!!w[k]} onChange={(e) => up({ [k]: e.target.checked })} />
          {l}
        </label>
      ))}
    </>
  );
}
