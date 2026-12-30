/**
 * KT28-15: smysl otáčení soukolí. Vazba Ozubení váže natočení kol kolem os jejich VYBRANÝCH PLOCH; míří-li osa jedné plochy opačně
 * (díl vložený obráceně, válec s osou −Z), točí se vnější kola proti skutečnosti souhlasně. Tady se skutečný smysl spočítá ve
 * světových souřadnicích a porovná s druhem soukolí: vnější ozubení proti sobě, vnitřní, řetěz a řemen souhlasně, kuželové
 * a šnekové podle rychlosti v záběru. Druh se pozná z prvků kol, jinak platí `Mate.wheels`, jinak „stejný smysl“ (flip).
 */
import { fmt } from "../agent-asm";
import { geoProvider, leafId, type AsmEnv } from "../asm-agent";
import { studyDoc } from "../asm-agent-kin";
import { flattenAssembly } from "../assembly";
import { kindOfExt } from "../gears/registry";
import type { GearData, GearKind } from "../gears/types";
import { tr } from "../i18n";
import { mateLost, type GeoProvider } from "../mates";
import { apply3 } from "../assembly";
import { poseOf } from "../mates-kin";
import type { CadDoc, Mate, MateRef, Vec3 } from "../types";

/** druh soukolí, podle kterého se smysl kontroluje; „other“ = převod přes další kola – nekontroluje se */
export type Wheels = "external" | "internal" | "chain" | "belt" | "other";
export type MeshKind = Wheels | "bevel" | "worm" | "same" | "unknown";
export type WheelTurn = { compId: string; name: string; at: Vec3; /** osa otáčení (jednotkový vektor), kolem které se kolo točí kladně (pravidlo pravé ruky) */ axis: Vec3; r: number };
export type GearSense = {
  mate: string;
  no: number;
  kind: MeshKind;
  /** odkud je druh: prvky kol / zadání u vazby / odhad z příznaku „stejný smysl“ */
  from: "wheels" | "mate" | "flip";
  /** otáčky kolo A ku kolu B */
  ratio: number;
  turn: [WheelTurn, WheelTurn];
  parallel: boolean;
  /** rovnoběžné osy: točí se kola stejným směrem? */
  same?: boolean;
  /** odpovídá smysl druhu? null = nejde nebo se nemá posuzovat */
  ok: boolean | null;
};

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec3) => Math.hypot(...a);
const unit = (a: Vec3): Vec3 => mul(a, 1 / (len(a) || 1));

type Wheel = { kind: GearKind; data: GearData; /** osa prvku (místní +Z) ve světě */ z: Vec3 };
/** prvek kola v dílu, na jehož plochu vazba ukazuje */
function wheelOf(doc: CadDoc, ref: MateRef): Wheel | null {
  const top = doc.components?.find((c) => c.id === ref.compId);
  const src = ref.leaf && ref.leaf !== ref.compId ? flattenAssembly(doc).find((l) => leafId(l) === ref.leaf) : null;
  const s = src ? src.comp.source : top?.source;
  if (!top || !s || s.kind !== "part") return null;
  const f = s.doc.features.find((x) => x.type === "ext" && x.ext.startsWith("gear.") && !x.suppressed);
  if (!f || f.type !== "ext") return null;
  const def = kindOfExt(f.ext);
  // osa prvku dílu v podsestavě se natočí jinak než díl nejvyšší úrovně – tam osu určí jen plocha
  const z: Vec3 = src ? [0, 0, 0] : apply3(poseOf(top.placement).R, [0, 0, 1]);
  return { kind: f.ext.slice(5) as GearKind, data: { ...(def?.defaults() ?? {}), ...(f.data ?? {}) } as GearData, z };
}

const OUTER = new Set<GearKind>(["spur", "helical", "herringbone", "cycloid"]);
function kindFrom(a: Wheel | null, b: Wheel | null): MeshKind | null {
  if (!a || !b) return null;
  const has = (k: GearKind) => a.kind === k || b.kind === k;
  if (a.kind === "sprocket" && b.kind === "sprocket") return "chain";
  if (a.kind === "pulley" && b.kind === "pulley") return "belt";
  if (a.kind === "bevel" && b.kind === "bevel") return "bevel";
  if (has("worm") && has("wormwheel")) return "worm";
  if (has("internal") && (OUTER.has(a.kind) || OUTER.has(b.kind))) return "internal";
  return OUTER.has(a.kind) && OUTER.has(b.kind) ? "external" : null;
}
const EXPECT_SAME: Partial<Record<MeshKind, boolean>> = { external: false, internal: true, chain: true, belt: true, same: true };

/** smysl otáčení jedné vazby Ozubení; null = vazba bez geometrie, potlačená nebo jiného druhu */
export function gearSense(doc: CadDoc, m: Mate, geo: GeoProvider): GearSense | null {
  if (m.type !== "gear" || m.suppressed || mateLost(m)) return null;
  const side = (ref: MateRef) => {
    const c = doc.components?.find((x) => x.id === ref.compId);
    const g = c && geo(ref);
    if (!c || !g) return null;
    const P = poseOf(c.placement);
    const o = apply3(P.R, g.origin);
    return { c, n: unit(apply3(P.R, g.normal)), at: [o[0] + P.p[0], o[1] + P.p[1], o[2] + P.p[2]] as Vec3, r: g.radius ?? 0 };
  };
  const A = side(m.a);
  const B = side(m.b);
  if (!A || !B) return null;
  // rovnice vazby (mates-kin.ts): dA ∓ i·dB = 0 → A se točí kladně kolem své osy, B kladně (flip), nebo záporně
  const wa = A.n;
  const wb = mul(B.n, m.flip ? 1 : -1);
  const ratio = Math.abs(m.value ?? 1) || 1;
  const fa = wheelOf(doc, m.a);
  const fb = wheelOf(doc, m.b);
  const native = kindFrom(fa, fb);
  const kind: MeshKind = m.wheels ?? native ?? (m.flip ? "same" : "external");
  const from = m.wheels ? "mate" : native ? "wheels" : "flip";
  const c = dot(wa, wb);
  const parallel = Math.abs(c) > 0.9999;
  const rel = sub(B.at, A.at);
  const off = sub(rel, mul(wa, dot(rel, wa)));
  const gap = len(off);
  let ok: boolean | null = null;
  if (kind === "bevel" && fa && fb && len(fa.z) && len(fb.z)) {
    // obě kola leží na stejnou stranu od společného vrcholu (místní −Z) → v záběru stejná rychlost, když se kolem svých os točí opačně
    const s = dot(wa, fa.z) * dot(wb, fb.z);
    ok = Math.abs(s) > 1e-6 ? s < 0 : null;
  } else if (kind === "worm" && fa && fb) {
    // šnek se posouvá jako šroub: pravý závit otáčený kladně kolem u žene protikus proti u
    const [W, G, w, g] = fa.kind === "worm" ? [A, B, wa, wb] : [B, A, wb, wa];
    const hand = (fa.kind === "worm" ? fa : fb).data.hand === "left" ? -1 : 1;
    const to = sub(W.at, G.at);
    const arm = sub(to, mul(g, dot(to, g)));
    const v = dot(cross(g, sub(arm, mul(w, dot(arm, w)))), w);
    ok = Math.abs(v) > 1e-6 ? v * hand < 0 : null;
  } else if (parallel && gap > 1e-3 && EXPECT_SAME[kind] !== undefined) ok = c > 0 === EXPECT_SAME[kind];
  // poloměry šipek: roztečné kružnice z osové vzdálenosti a převodu (rB = i·rA), nejméně kus za dírou
  const inner = kind === "internal";
  const rA = parallel && gap > 1e-3 ? gap / (inner && ratio !== 1 ? Math.abs(ratio - 1) : 1 + ratio) : 0;
  const r = (hole: number, pitch: number) => Math.max(pitch * 0.8, hole * 1.25, 1);
  return {
    mate: m.id,
    no: (doc.mates ?? []).findIndex((x) => x.id === m.id) + 1,
    kind,
    from,
    ratio,
    turn: [
      { compId: A.c.id, name: A.c.name, at: A.at, axis: wa, r: r(A.r, rA) },
      { compId: B.c.id, name: B.c.name, at: B.at, axis: wb, r: r(B.r, rA * ratio) },
    ],
    parallel,
    ...(parallel ? { same: c > 0 } : {}),
    ok,
  };
}

export const sensesOf = (doc: CadDoc, geo: GeoProvider, ids?: ReadonlySet<string>): GearSense[] => (doc.mates ?? []).flatMap((m) => ((!ids || ids.has(m.id)) && gearSense(doc, m, geo)) || []);
/** smysl všech soukolí po načtení geometrie (příkaz i panel) */
export async function gearSenses(doc: CadDoc, env: AsmEnv): Promise<GearSense[]> {
  if (!doc.mates?.some((m) => m.type === "gear" && !m.suppressed)) return [];
  const ready = await studyDoc(doc, env);
  return sensesOf(ready, geoProvider(ready, env));
}
/** zadaný druh soukolí vazby `id` + orientace, která mu při skutečném směru os odpovídá (geometrii si načte) */
export async function wheelsOf(doc: CadDoc, id: string, wheels: Wheels, env: AsmEnv): Promise<Pick<Mate, "wheels" | "flip">> {
  const ready = await studyDoc(doc, env);
  const m = ready.mates!.find((x) => x.id === id)!;
  const s = gearSense(ready, { ...m, wheels }, geoProvider(ready, env));
  return { wheels, flip: s?.ok === false ? !m.flip : !!m.flip };
}

/* ───────────────────────── texty ───────────────────────── */

export const WHEELS_LABEL: Record<Wheels, string> = { external: "Vnější ozubení", internal: "Vnitřní ozubení", chain: "Řetěz", belt: "Řemen", other: "Přes další kola (smysl nekontrolovat)" };
const KIND_TEXT: Record<MeshKind, () => string> = {
  external: () => tr("vnější ozubení"),
  internal: () => tr("vnitřní ozubení"),
  chain: () => tr("řetěz"),
  belt: () => tr("řemen"),
  other: () => tr("převod přes další kola"),
  bevel: () => tr("kuželové soukolí"),
  worm: () => tr("šnekové soukolí"),
  same: () => tr("vnitřní ozubení nebo řemen"),
  unknown: () => "",
};
/** hlavní osa pohledu: kladný směr největší složky */
function viewAxis(v: Vec3): { dir: Vec3; label: string } {
  const i = [0, 1, 2].reduce((b, k) => (Math.abs(v[k]) > Math.abs(v[b]) + 1e-9 ? k : b), 0);
  const dir = v[i] < 0 ? mul(v, -1) : v;
  return { dir, label: dir[i] > 0.9999 ? "XYZ"[i] : `[${dir.map((x) => fmt(x, 3)).join("; ")}]` };
}
/** „„Pastorek“ ↺ · „Kolo“ ↻ (pohled proti ose Z)“; ↺ = proti hodinám */
export function turnText(s: GearSense): string {
  const part = (t: WheelTurn, d: Vec3) => `„${t.name}“ ${dot(t.axis, d) > 0 ? "↺" : "↻"}`;
  const a = viewAxis(s.turn[0].axis);
  if (s.parallel) return tr("{0} · {1} (pohled proti ose {2})", part(s.turn[0], a.dir), part(s.turn[1], a.dir), a.label);
  const b = viewAxis(s.turn[1].axis);
  return tr("{0} (pohled proti ose {1}) · {2} (pohled proti ose {3})", part(s.turn[0], a.dir), a.label, part(s.turn[1], b.dir), b.label);
}
const wayText = (s: GearSense) => (s.parallel ? (s.same ? tr("točí se souhlasně") : tr("točí se proti sobě")) : "");
/** řádek protokolu o jednom soukolí */
export function senseLine(s: GearSense): string {
  const verdict = s.ok === true ? ` – ${KIND_TEXT[s.kind]()} ✓` : s.ok === false ? ` – ${KIND_TEXT[s.kind]()} ✗` : "";
  return tr("  smysl otáčení: {0}", [turnText(s), wayText(s)].filter(Boolean).join(" · ") + verdict);
}
/** věta varování: co je špatně a jak to opravit */
export function senseProblem(s: GearSense): string {
  const need = s.kind === "external" ? tr("se má točit proti sobě") : s.kind === "bevel" || s.kind === "worm" ? tr("by v záběru zuby šly proti sobě") : tr("se má točit souhlasně");
  return `${turnText(s)}${wayText(s) ? ` – ${wayText(s)}` : ""}, ${KIND_TEXT[s.kind]()} ${need}`;
}
const FIX: Partial<Record<MeshKind, string>> = { external: "vnější", internal: "vnitřní", chain: "řetěz", belt: "řemen", same: "vnitřní" };
export type SenseCode = { code: string; args: unknown[]; data: GearSense };
/** příkaz, který smysl spraví */
export const senseFix = (s: GearSense): string => (FIX[s.kind] ? `sestava vazba ${s.no} druh ${FIX[s.kind]}` : `sestava vazba ${s.no} obráceně`);
/** jedna věta o smyslu (panel vazby) */
export const senseText = (s: GearSense): string => [turnText(s), wayText(s), KIND_TEXT[s.kind]()].filter(Boolean).join(" · ") + (s.ok ? " ✓" : "");
/** záznamy ⚠ mate.gear-sense pro soukolí s nesprávným smyslem (`ids` = jen tyto vazby) */
export const senseCodes = (list: GearSense[]): SenseCode[] =>
  list.filter((s) => s.ok === false).map((s) => ({ code: "mate.gear-sense", args: [s.no, senseProblem(s), senseFix(s)], data: s }));
/** strojové klíče výpisu (stálé názvy) */
export const senseKv = (list: GearSense[]): string => `gears=${list.length} wrong=${list.filter((s) => s.ok === false).length}${list.length ? ` senses=${list.map((s) => `${s.no}:${s.kind}:${s.same === undefined ? "-" : s.same ? "same" : "opposite"}:${s.ok === null ? "unchecked" : s.ok ? "ok" : "wrong"}`).join(",")}` : ""}`;
export function senseLines(list: GearSense[]): string[] {
  if (!list.length) return [tr("Sestava nemá žádnou vazbu Ozubení – smysl otáčení není u čeho určit.")];
  return [tr("Smysl otáčení soukolí ({0}):", list.length), ...list.map((s) => ` ${s.ok === false ? "✗" : s.ok ? "✓" : "·"} ${tr("vazba {0}", s.no)}: ${senseText(s)}`)];
}

/* ───────────────────────── šipky ve 3D ───────────────────────── */

type Gfx = { points: Vec3[]; lines: [Vec3, Vec3][]; labels: { pos: Vec3; text: string }[] };
/** oblouk 270° se šipkou kolem osy kola; konec šipky ukazuje směr otáčení */
function arrow(t: WheelTurn, start: number): [Vec3, Vec3][] {
  const w = unit(t.axis);
  const u = unit(cross(Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], w));
  const v = cross(w, u);
  const at = (a: number, r: number): Vec3 => [0, 1, 2].map((i) => t.at[i] + r * (Math.cos(a) * u[i] + Math.sin(a) * v[i])) as Vec3;
  const out: [Vec3, Vec3][] = [];
  const N = 36;
  const span = 1.5 * Math.PI;
  for (const r of [t.r, t.r * 1.015, t.r * 0.985]) for (let i = 0; i < N; i++) out.push([at(start + (span * i) / N, r), at(start + (span * (i + 1)) / N, r)]);
  const tip = at(start + span + 0.18, t.r);
  for (const k of [0.8, 0.87, 0.94, 1.06, 1.13, 1.2]) out.push([at(start + span - 0.12, t.r * k), tip]);
  return out;
}
/** překryv 3D okna: šipky obou kol a popisky „A ↺“ */
export function senseGfx(list: GearSense[]): Gfx {
  const g: Gfx = { points: [], lines: [], labels: [] };
  for (const s of list)
    s.turn.forEach((t) => {
      g.lines.push(...arrow(t, Math.PI / 4));
      const v = viewAxis(t.axis);
      g.points.push(t.at);
      g.labels.push({ pos: t.at, text: `${t.name} ${dot(t.axis, v.dir) > 0 ? "↺" : "↻"}${s.ok === false ? " ✗" : ""}` });
    });
  return g;
}
