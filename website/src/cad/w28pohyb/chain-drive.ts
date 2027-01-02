/**
 * KT28-18: řetěz nebo ozubený řemen po dráze kolem kol sestavy. Kola se čtou z prvků (řetězové kolo, řemenice), články vzniknou
 * jako skutečné komponenty (počítají se do kusovníku i exportu) a jejich polohu drží dráha – i při otáčení v pohybové studii
 * (chain-follow.ts). Přebytek délky, chyba rozteče, opásání a napnutí jsou čísla, ne odhad.
 */
import { apply3, rotMatrix } from "../assembly";
import { toDirection } from "../ext/place";
import { fmt, nf } from "../gears/common";
import { kindOfExt } from "../gears/registry";
import { ARC_BELTS, beltInfo, CHAINS, HTD, STD_BELTS, TBELTS } from "../gears/tables";
import type { GearData } from "../gears/types";
import { tr } from "../i18n";
import { BELT_MATERIAL } from "../library/belt-shape";
import { box, cyl, part } from "../library/util";
import { mul3 } from "../assembly";
import { placementOf, poseOf } from "../mates-kin";
import { uid, type AsmComponent, type CadDoc, type ChainDrive, type ChainWheel, type Feature, type Mate, type Placement, type Vec3 } from "../types";
import { chainPath } from "./chain-path";
import type { FaceRow } from "../mates";
import { ownWheel, type DriveType, type OwnSpec, type Wheel } from "./own-wheel";
import { backOf, beltLabel, beltTypeOf, grooveStep, neutralOf, seriesLength, smoothBeltDoc } from "./smooth-belt";
import { beltLength, chainFrame, chainPins, followChains, type ChainFrame } from "./chain-follow";

const TAU = 2 * Math.PI;
const DEG = 180 / Math.PI;
const wrapPi = (a: number) => a - TAU * Math.round(a / TAU);

/** řetězové kolo / řemenice v komponentě */
export function chainWheel(c: AsmComponent): Wheel {
  const fail = () => new Error(tr("„{0}“ není řetězové kolo ani řemenice z tabulky ozubení – vlastní kolo potřebuje druh: sestava řetěz 08B „{0}“ … · sestava řemen klínový SPA „{0}“ d 125 … · sestava řemen plochý 50x3 „{0}“ …", c.name));
  if (c.source.kind !== "part") throw fail();
  const f = c.source.doc.features.find((x) => x.type === "ext" && (x.ext === "gear.sprocket" || x.ext === "gear.pulley") && !x.suppressed);
  if (!f || f.type !== "ext") throw fail();
  const def = kindOfExt(f.ext)!;
  const data = { ...def.defaults(), ...(f.data ?? {}) } as GearData;
  const g = def.compute(def.read(data)) as { p: number; d?: number; d0?: number; b?: number; B?: number };
  const z = Number(data.z);
  // místní soustava kola (gears/index.ts): osa +Z, zub 0 na +X, čelo z = 0; pak natočení, směr osy a poloha prvku (placeShape)
  const dir = toDirection(data.axis) ?? { kind: "axis" as const, axis: "Z" as const };
  const n0: Vec3 | null = dir.kind === "axis" ? [dir.axis === "X" ? 1 : 0, dir.axis === "Y" ? 1 : 0, dir.axis === "Z" ? 1 : 0] : dir.kind === "vector" ? dir.v : null;
  const at = Array.isArray(data.position) ? (data.position as Vec3) : ([0, 0, 0] as Vec3);
  if (!n0 || data.positionRef) throw new Error(tr("kolo „{0}“ má osu nebo polohu zadanou odkazem – pro řetěz a řemen ji zadej osou X / Y / Z a souřadnicemi", c.name));
  const l = Math.hypot(...n0) || 1;
  const n: Vec3 = [n0[0] / l, n0[1] / l, n0[2] / l];
  const s = Math.hypot(n[0], n[1]);
  // otočení Z → n kolem osy Z × n (u −Z kolem X)
  const k: Vec3 = s < 1e-9 ? [1, 0, 0] : [-n[1] / s, n[0] / s, 0];
  const co = n[2];
  const rot = (v: Vec3): Vec3 => {
    const cr: Vec3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - co);
    return [v[0] * co + cr[0] * s + k[0] * d, v[1] * co + cr[1] * s + k[1] * d, v[2] * co + cr[2] * s + k[2] * d];
  };
  const a = Math.PI / z + (Number(data.turn) || 0) / DEG;
  const mid = (g.B ?? g.b ?? 0) / 2;
  const chain = f.ext === "gear.sprocket";
  return {
    comp: c.id,
    c: [at[0] + n[0] * mid, at[1] + n[1] * mid, at[2] + n[2] * mid],
    n,
    x: rot([Math.cos(a), Math.sin(a), 0]),
    r: (chain ? g.d! : g.d0!) / 2,
    z,
    kind: chain ? "chain" : "belt",
    label: String(chain ? data.chain : data.profile).toUpperCase(),
    pitch: g.p,
    rows: chain ? Math.max(1, Number(data.rows) || 1) : 1,
    w: Number(data.w) || 10,
    name: c.name,
  };
}

/** článek: čepy v [0,0] a [p,0], osa čepů Z, střed řetězu z = 0 */
function chainLink(w: Wheel, outer: boolean): CadDoc {
  const { p, d1, b1, pt, h2 } = CHAINS[w.label] ?? { p: w.pitch, d1: w.pitch * 0.66, b1: w.pitch * 0.6, pt: w.pitch * 1.1, h2: w.pitch * 0.92 };
  // tloušťka destiček a průměr čepu podle poměrů běžných válečkových řetězů; vůle čep–díra 0,1 mm na poloměr
  const s = Math.round(p * 12) / 100;
  const pin = Math.round(p * 35) / 100;
  const F: Feature[] = [];
  const plate = (name: string, z: number, h: number, t: number) => F.push(box(name, [p, h, t], [p / 2, 0, z + t / 2]), cyl(tr("{0} – oblouk", name), h, t, z), cyl(tr("{0} – oblouk 2", name), h, t, z, "add", "Z", [p, 0]));
  const row = (i: number) => (i - (w.rows - 1) / 2) * pt;
  if (outer) {
    const z0 = b1 / 2 + s + 0.1;
    plate(tr("Destička"), row(0) - z0 - s, h2 * 0.9, s);
    for (let i = 0; i + 1 < w.rows; i++) {
      const lo = row(i) + z0;
      const hi = row(i + 1) - z0;
      if (hi - lo > 0.2) plate(tr("Mezidestička"), lo, h2 * 0.9, hi - lo);
    }
    plate(tr("Destička"), row(w.rows - 1) + z0, h2 * 0.9, s);
    const from = row(0) - z0 - s;
    const L = row(w.rows - 1) + z0 + s - from;
    F.push(cyl(tr("Čep"), pin, L, from), cyl(tr("Čep"), pin, L, from, "add", "Z", [p, 0]));
  } else {
    for (let i = 0; i < w.rows; i++) {
      plate(tr("Destička"), row(i) - b1 / 2 - s, h2, s);
      plate(tr("Destička"), row(i) + b1 / 2, h2, s);
      F.push(cyl(tr("Váleček"), d1, b1, row(i) - b1 / 2), cyl(tr("Váleček"), d1, b1, row(i) - b1 / 2, "add", "Z", [p, 0]));
    }
    const L = (w.rows - 1) * pt + b1 + 2 * s + 2;
    F.push(cyl(tr("Díra čepu"), pin + 0.2, L, -L / 2, "cut"), cyl(tr("Díra čepu"), pin + 0.2, L, -L / 2, "cut", "Z", [p, 0]));
  }
  const f0 = F[0];
  if (f0.type === "box") f0.mode = "new";
  return part(tr(outer ? "Článek vnější {0}" : "Článek vnitřní {0}", w.label), "steel", F);
}
/** rozteč řemenu: hřbet a zub (zjednodušený lichoběžník), roztečná čára y = 0, vnější strana −Y (kolo leží na straně +Y) */
function beltLink(w: Wheel): CadDoc {
  const h = HTD[w.label] ?? ARC_BELTS[w.label];
  const { hg, u2 } = beltInfo(w.label)!;
  const u = u2 / 2;
  const depth = hg * 0.9;
  const width = h ? h.r * 1.6 : (TBELTS[w.label]?.br ?? STD_BELTS[w.label].w * 0.8) * 0.75;
  const back = w.pitch * 0.25;
  // AU28-13: řemen není z oceli; tvar slouží k uspořádání dráhy, skutečný profil mají normálie (library/belts-timing.ts)
  const doc = part(tr("Rozteč řemenu {0}", w.label), BELT_MATERIAL, [box(tr("Hřbet"), [w.pitch, back + u, w.w], [0, (u - back) / 2, 0], "new"), box(tr("Zub"), [width, depth, w.w], [0, u + depth / 2, 0])]);
  return { ...doc, props: { note: tr("zjednodušený tvar zubu – jen pro uspořádání, ne pro výrobu") } };
}

export type ChainReport = {
  no: number; ch: ChainDrive; links: number; path: number; /** přebytek délky [mm] (záporný = chybí) */ slack: number;
  /** největší chyba rozteče mezi čepy [mm] */ pitchErr: number; wrap: number[]; /** neshoda zubů kol s články [mm] */ phase: number[];
  plane: number; /** převod vazby proti převodu podle kol */ ratio: { mate: number; drive: number } | null; /** řemen byl postaven pro jinou polohu kol [mm] */ stale: number; /** posun napínaného kola [mm], kterým přebytek zmizí */ tension: { name: string; move: number } | null; names: string[];
};
const frameOf = (doc: CadDoc, ch: ChainDrive) => chainFrame(ch, (id) => doc.components?.find((c) => c.id === id)?.placement);

function phaseErr(ch: ChainDrive, F: ChainFrame): number[] {
  const a = ch.a0 + wrapPi(F.gap[0] - ch.a0);
  const pins = chainPins(ch, F, a);
  return ch.wheels.map((w, i) => {
    // čep nejblíž středu opásání proti nejbližší mezeře
    const seg = F.path.segs.find((s) => s.wheel === i);
    if (!seg || !w.z) return 0;
    const mid = seg.from! + ((w.out ? -1 : 1) * seg.sweep!) / 2;
    const ang = pins.map((q) => ({ d: Math.hypot(q.p[0] - F.centers[i][0], q.p[1] - F.centers[i][1]), a: Math.atan2(q.p[1] - F.centers[i][1], q.p[0] - F.centers[i][0]) })).filter((q) => Math.abs(q.d - w.r) < 1e-3 * w.r + 1e-6);
    if (!ang.length) return 0;
    const best = ang.reduce((x, y) => (Math.abs(wrapPi(y.a - mid)) < Math.abs(wrapPi(x.a - mid)) ? y : x));
    const e = ((best.a - F.gap[i]) * w.z) / TAU;
    return (e - Math.round(e)) * ch.pitch;
  });
}

/** převod podle kol (zuby, u hladkého řemene průměry neutrálního vlákna) proti převodu vazby Ozubení */
function ratioOf(doc: CadDoc, ch: ChainDrive): ChainReport["ratio"] {
  const m = doc.mates?.find((x) => x.id === ch.mate);
  const [a, b] = m ? [m.a, m.b].map((r) => ch.wheels.find((w) => w.comp === r.compId)) : [];
  if (!m || !a || !b || m.value === undefined) return null;
  const k = ch.smooth ? neutralOf(beltTypeOf(ch.smooth)) : 0;
  return { mate: Math.abs(m.value), drive: ch.smooth ? (b.r + k) / (a.r + k) : b.z / a.z };
}
const staleOf = (ch: ChainDrive, F: ChainFrame) => (ch.smooth ? Math.max(0, ...ch.smooth.made.map((q, i) => Math.hypot(q[0] - F.centers[i][0], q[1] - F.centers[i][1]))) : 0);

export function chainReport(doc: CadDoc, ch: ChainDrive): ChainReport | null {
  const F = frameOf(doc, ch);
  if (!F) return null;
  const X = beltLength(ch) / ch.pitch;
  const L = (move: number, j: number) => {
    const seg = F.path.segs.find((s) => s.wheel === j)!;
    const m = seg.from! + ((ch.wheels[j].out ? -1 : 1) * seg.sweep!) / 2;
    const P = chainPath(ch.wheels.map((w, i) => ({ c: i === j ? [F.centers[i][0] + move * Math.cos(m), F.centers[i][1] + move * Math.sin(m)] : F.centers[i], r: w.r, z: w.z, ...(w.out ? { out: true } : {}) })), ch.pitch);
    return P ? P.total * ch.pitch : null;
  };
  const slack = X * ch.pitch - F.path.total * ch.pitch;
  // napíná se napínák (poslední kolo mimo dvojici), u dvou kol osová vzdálenost
  const j = ch.wheels.length > 2 ? Math.max(...ch.wheels.map((_, i) => i).filter((i) => ch.idlers?.includes(ch.wheels[i].comp))) : 1;
  let tension: ChainReport["tension"] = null;
  if (Number.isFinite(j) && F.path.segs.some((s) => s.wheel === j)) {
    let m = 0;
    for (let k = 0; k < 12; k++) {
      const l0 = L(m, j);
      const l1 = L(m + 0.01, j);
      if (l0 === null || l1 === null || Math.abs(l1 - l0) < 1e-9) { m = NaN; break; }
      m += ((X * ch.pitch - l0) * 0.01) / (l1 - l0);
    }
    if (Number.isFinite(m)) tension = { name: name(doc, ch.wheels[j].comp), move: m };
  }
  const pins = chainPins(ch, F, ch.a0 + wrapPi(F.gap[0] - ch.a0));
  const pitchErr = ch.kind === "belt" ? 0 : Math.max(...pins.map((q, k) => { const r = pins[(k + 1) % pins.length]; return Math.abs(Math.hypot(r.p[0] - q.p[0], r.p[1] - q.p[1]) - ch.pitch); }));
  return { no: (doc.chains ?? []).indexOf(ch) + 1, ch, links: ch.links.length, path: F.path.total * ch.pitch, slack, pitchErr, wrap: F.path.wrap.map((w) => w * DEG), phase: phaseErr(ch, F), plane: F.plane, ratio: ratioOf(doc, ch), stale: staleOf(ch, F), tension, names: ch.wheels.map((w) => name(doc, w.comp)) };
}
const name = (doc: CadDoc, id: string) => doc.components?.find((c) => c.id === id)?.name ?? id;

export type ChainSpec = { mate?: Mate; comps: string[]; idlers: { comp: string; out: boolean }[]; count?: number; replace?: ChainDrive; /** AU28-14: nechat kola natočená, jak jsou */ keep?: boolean; /** druh řetězu / řemenu pro vlastní kola, jejich zadané hodnoty a plochy (svět) */ type?: DriveType; own?: Record<string, OwnSpec>; faces?: Record<string, FaceRow[]>; /** hladký řemen: délka [mm] a počet vedle sebe */ length?: number; belts?: number };
/** kolo, které založení řetězu pootočilo zuby do článků */
export type Turned = { comp: string; name: string; /** ve směru osy dráhy [°] */ deg: number };
/** založí (nebo nahradí) řetěz / řemen: ověří kola, spočítá počet článků, srovná zuby a vloží články */
export function makeChain(doc: CadDoc, o: ChainSpec): { doc: CadDoc; ch: ChainDrive; turned: Turned[]; notes: string[] } {
  const byId = (id: string) => doc.components!.find((c) => c.id === id)!;
  const wheel = (id: string, idler?: { out: boolean }): Wheel => {
    const smooth = o.type && ("v" in o.type || "t" in o.type);
    return o.type && (smooth || !isTableWheel(byId(id)) || o.own?.[id]) ? ownWheel(byId(id), o.type, o.own?.[id], o.faces?.[id] ?? [], idler) : chainWheel(byId(id));
  };
  const main = o.comps.map((id) => wheel(id));
  const idle = o.idlers.map((x) => ({ ...wheel(x.comp, x), ...(x.out ? { out: true as const } : {}) }));
  const all = [...main, ...idle];
  const w0 = main[0];
  for (const w of all) {
    if (w.kind !== w0.kind || w.label !== w0.label || (!o.type && w.rows !== w0.rows)) throw new Error(tr("kola „{0}“ ({1}) a „{2}“ ({3}) nemají stejný řetěz nebo řemen", w0.name, w0.label, w.name, w.label));
    const n = apply3(rotMatrix(byId(w.comp).placement.rotation), w.n);
    const n0 = apply3(rotMatrix(byId(w0.comp).placement.rotation), w0.n);
    if (Math.abs(Math.abs(n[0] * n0[0] + n[1] * n0[1] + n[2] * n0[2]) - 1) > 1e-6) throw new Error(tr("osy kol „{0}“ a „{1}“ nejsou rovnoběžné – řetěz ani řemen přes ně nejde vést", w0.name, w.name));
  }
  if (new Set(all.map((w) => w.comp)).size !== all.length) throw new Error(tr("stejné kolo je v dráze dvakrát"));
  const base = { id: o.replace?.id ?? uid(), kind: w0.kind, label: w0.label, pitch: w0.pitch, ...(o.mate ? { mate: o.mate.id } : {}), ...(idle.length ? { idlers: idle.map((w) => w.comp) } : {}), links: [], a0: 0, ...(o.type ? { typed: true as const } : {}), ...(o.keep ? { keep: true as const } : {}) };
  const strip = (w: Wheel): ChainWheel => ({ comp: w.comp, c: w.c, n: w.n, x: w.x, r: w.r, z: w.z, ...(w.own ? { own: w.own } : {}), ...(w.out ? { out: true } : {}) });
  // napínák se zařadí tam, kde je dráha nejkratší
  let order = main;
  for (const x of idle) {
    const tries = order.map((_, i) => [...order.slice(0, i + 1), x, ...order.slice(i + 1)]).map((l) => ({ l, F: frameOf(doc, { ...base, wheels: l.map(strip) }) })).filter((t) => t.F);
    if (!tries.length) throw new Error(tr("přes napínák „{0}“ dráha nejde vést – kola se překrývají nebo by se dráha křížila; zkus zvenku / zevnitř", x.name));
    order = tries.reduce((a, b) => (b.F!.path.total < a.F!.path.total ? b : a)).l;
  }
  const wheels = order.map(strip);
  const F = frameOf(doc, { ...base, wheels });
  if (!F) throw new Error(tr("dráha kolem kol nejde vést – kola se překrývají"));
  const notes = all.flatMap((w) => (w.note ? [w.note] : []));
  if (o.type && ("v" in o.type || "t" in o.type)) return { ...makeSmooth(doc, o, o.type, { ...base, wheels }), turned: [], notes };
  const T = F.path.total;
  const min = Math.ceil(T - 0.02);
  const step = w0.kind === "chain" ? 2 : 1;
  const count = o.count ?? Math.max(step * Math.round(T / step), step * Math.ceil(min / step));
  if (step === 2 && count % 2) throw new Error(tr("řetěz má lichý počet článků ({0}) – vnitřní a vnější články se střídají, zadej sudý počet", count));
  if (count < min) throw new Error(tr("{0} článků na dráhu nestačí – potřeba je {1} (dráha {2} mm)", count, step * Math.ceil(min / step), mm(T * w0.pitch)));
  if (count > 2000) throw new Error(tr("dráha by měla {0} článků – nejvýš 2000", count));
  const old = new Set(o.replace?.links ?? []);
  const w1 = { ...w0, w: Math.min(...all.filter((w) => w.w > 0).map((w) => w.w)) };
  const kinds = w0.kind === "chain" ? [chainLink(w0, false), chainLink(w0, true)] : [beltLink(w1)];
  const group = tr(w0.kind === "chain" ? "Řetěz {0}" : "Řemen {0}", w0.label);
  const links = Array.from({ length: count }, (_, k): AsmComponent => ({ id: uid(), name: kinds[k % kinds.length].name, source: { kind: "part", doc: kinds[k % kinds.length] }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, group, color: w0.kind === "chain" ? (k % 2 ? "#8b95a1" : "#5f6b78") : "#3a3f45" }));
  const ch: ChainDrive = { ...base, wheels, links: links.map((c) => c.id), a0: F.gap[0] };
  let comps = [...(doc.components ?? []).filter((c) => !old.has(c.id))];
  // zuby dalších kol do článků: pootočení kolem vlastní osy (převod vazby se pak zachytí z nové polohy)
  const turned = new Map<string, Turned>();
  phaseErr(ch, F).forEach((e, i) => {
    const c = byId(wheels[i].comp);
    if (!i || o.keep || Math.abs(e) < 1e-6 || c.fixed) return;
    const a = (e / ch.pitch) * (TAU / wheels[i].z);
    const P = poseOf(c.placement);
    const [x, y, z] = F.N;
    const [s, k] = [Math.sin(a), 1 - Math.cos(a)];
    const R = mul3([1 - k * (y * y + z * z), k * x * y - s * z, k * x * z + s * y, k * x * y + s * z, 1 - k * (x * x + z * z), k * y * z - s * x, k * x * z - s * y, k * y * z + s * x, 1 - k * (x * x + y * y)], P.R);
    const now = apply3(P.R, wheels[i].c);
    const next = apply3(R, wheels[i].c);
    turned.set(c.id, { comp: c.id, name: c.name, deg: a * DEG });
    comps = comps.map((q) => (q.id === c.id ? { ...q, placement: placementOf({ R, p: [P.p[0] + now[0] - next[0], P.p[1] + now[1] - next[1], P.p[2] + now[2] - next[2]] }) } : q));
  });
  const mates = doc.mates?.map((m) => {
    if (m.type !== "gear" || !m.phase || !(turned.has(m.a.compId) || turned.has(m.b.compId))) return m;
    const { phase: _p, ...rest } = m;
    void _p;
    return rest as Mate;
  });
  const chains = o.replace ? doc.chains!.map((c) => (c.id === o.replace!.id ? ch : c)) : [...(doc.chains ?? []), ch];
  const next: CadDoc = { ...doc, components: [...comps, ...links], ...(mates ? { mates } : {}), chains };
  // MT28-11: bez vazby mezi koly se vazby neřeší – články musí ležet na dráze už při založení
  followChains({ ...next, chains: [ch] }, links);
  return { doc: next, ch, turned: [...turned.values()], notes };
}
const isTableWheel = (c: AsmComponent) => c.source.kind === "part" && c.source.doc.features.some((x) => x.type === "ext" && (x.ext === "gear.sprocket" || x.ext === "gear.pulley") && !x.suppressed);

/** klínový / plochý řemen: jeden díl (nebo N kusů v drážkách) postavený po dráze; kola se nenatáčejí */
function makeSmooth(doc: CadDoc, o: ChainSpec, type: NonNullable<Extract<DriveType, { v: string } | { b: number }>>, base: ChainDrive): { doc: CadDoc; ch: ChainDrive } {
  const unit = chainFrame({ ...base, pitch: 1 }, (id) => doc.components?.find((c) => c.id === id)?.placement)!;
  const L = o.length ?? unit.path.total;
  if (!(L > 0)) throw new Error(tr("Délka řemene a průměry řemenic musí být kladné."));
  const n = o.belts ?? 1;
  if (!(n >= 1 && n <= 50)) throw new Error(tr("počet řemenů {0} – zadej 1 až 50", n));
  if (n > 1 && !grooveStep(type)) throw new Error(tr("rozteč drážek pro {0} není v tabulce – řemeny vedle sebe založ po jednom", beltLabel(type)));
  const part = smoothBeltDoc(type, unit.path, L);
  const old = new Set(o.replace?.links ?? []);
  const group = tr("Řemen {0}", beltLabel(type));
  const links = Array.from({ length: n }, (): AsmComponent => ({ id: uid(), name: part.name, source: { kind: "part", doc: part }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, ...(n > 1 ? { group } : {}) }));
  const ch: ChainDrive = { ...base, pitch: L, links: links.map((c) => c.id), a0: unit.gap[0], smooth: { ...("v" in type ? { v: type.v, b: 0, t: backOf(type) } : { b: type.b, t: type.t }), made: unit.centers } };
  const chains = o.replace ? doc.chains!.map((c) => (c.id === o.replace!.id ? ch : c)) : [...(doc.chains ?? []), ch];
  const next: CadDoc = { ...doc, components: [...(doc.components ?? []).filter((c) => !old.has(c.id)), ...links], chains };
  followChains({ ...next, chains: [ch] }, links);
  return { doc: next, ch };
}
export function removeChain(doc: CadDoc, ch: ChainDrive): CadDoc {
  const gone = new Set(ch.links);
  const { chains, ...rest } = doc;
  const left = chains!.filter((c) => c !== ch);
  return { ...rest, components: doc.components!.filter((c) => !gone.has(c.id)), ...(left.length ? { chains: left } : {}) };
}

/* ───────── texty ───────── */

const mm = (v: number, d = 2) => nf(Math.abs(v) < 0.5 * 10 ** -d ? 0 : v, d);
export const chainLabel = (ch: ChainDrive) => (ch.smooth ? tr(ch.smooth.v ? "klínový řemen {0}" : "plochý řemen {0}", ch.label) : tr(ch.kind === "chain" ? "řetěz {0}" : "řemen {0}", ch.label));
export function chainText(r: ChainReport): string {
  const sm = r.ch.smooth;
  if (sm) {
    const T = beltTypeOf(sm);
    const near = seriesLength(T, r.path);
    return [
      ...(r.links > 1 ? [tr("{0} řemeny vedle sebe po {1} mm", r.links, mm(grooveStep(T), 1))] : []),
      tr(sm.v ? "výpočtová délka {0} mm, dráha {1} mm" : "vnitřní délka {0} mm, dráha {1} mm", mm(r.ch.pitch), mm(r.path)),
      ...(near ? [tr("nejbližší délka řady {0} mm", mm(near))] : []),
      tr("opásání {0}", r.wrap.map((w) => `${mm(w, 1)}°`).join(" / ")),
    ].join(" · ");
  }
  const parts = [
    tr(r.ch.kind === "chain" ? "{0} článků po {1} mm" : "{0} zubů po {1} mm", r.links, mm(r.ch.pitch, 3)),
    tr("délka {0} mm, dráha {1} mm", mm(r.links * r.ch.pitch), mm(r.path)),
    r.slack >= 0 ? tr("přebytek {0} mm", mm(r.slack)) : tr("chybí {0} mm", mm(-r.slack)),
    tr("opásání {0}", r.wrap.map((w) => `${mm(w, 1)}°`).join(" / ")),
    ...(r.ch.kind === "chain" ? [tr("chyba rozteče nejvýš {0} mm", mm(r.pitchErr, 3))] : []),
  ];
  return parts.join(" · ");
}
/** co na dráze nesedí a čím se to spraví */
export function chainProblems(r: ChainReport): string[] {
  const out: string[] = [];
  if (Math.abs(r.slack) > (r.ch.smooth ? 0.5 : Math.max(0.5, 0.05 * r.ch.pitch)))
    out.push(tr("délka je o {0} mm {1} než dráha", mm(Math.abs(r.slack)), r.slack > 0 ? tr("větší") : tr("menší")) + (r.tension ? tr(" – posuň „{0}“ o {1} mm {2}", r.tension.name, mm(Math.abs(r.tension.move)), r.tension.move > 0 ? tr("proti řetězu (napnout)") : tr("od řetězu (povolit)")) : ""));
  const i = r.phase.reduce((b, e, k) => (Math.abs(e) > Math.abs(r.phase[b]) ? k : b), 0);
  if (Math.abs(r.phase[i]) > 0.02 * r.ch.pitch) out.push(tr("zuby kola „{0}“ nesedí do článků o {1} mm", r.names[i], mm(Math.abs(r.phase[i]))));
  if (r.stale > 0.01) out.push(tr("kola se od založení řemene posunula o {0} mm – zadej řemen znovu, ať leží na dráze", mm(r.stale)));
  if (r.ratio && Math.abs(r.ratio.mate / r.ratio.drive - 1) > 0.005) out.push(tr(r.ch.smooth ? "převod vazby {0} neodpovídá průměrům kol ({1}, bez prokluzu)" : "převod vazby {0} neodpovídá zubům kol ({1})", mm(r.ratio.mate, 4), mm(r.ratio.drive, 4)));
  if (r.plane > 0.1) out.push(tr("kola neleží v jedné rovině – odsazení {0} mm", mm(r.plane)));
  return out;
}
export const chainKv = (r: ChainReport) => `chain no=${r.no} kind=${r.ch.kind} type=${r.ch.label} p=${fmt(r.ch.pitch, 3)} links=${r.links} path=${fmt(r.path, 3)}mm slack=${fmt(r.slack, 3)}mm pitch.err=${fmt(r.pitchErr, 4)}mm wrap=${r.wrap.map((w) => fmt(w, 1)).join(",")} phase=${r.phase.map((w) => fmt(w, 3)).join(",")} plane=${fmt(r.plane, 3)}mm${r.tension ? ` tension=${fmt(r.tension.move, 3)}mm` : ""}`;
export const chainCodes = (list: ChainReport[]) => list.flatMap((r) => chainProblems(r).map((t) => ({ code: "chain.check", args: [String(r.no), chainLabel(r.ch), t] })));
/** příkaz, který řetěz znovu založí (export skriptu); `no` = číslo vazby ve skriptu */
export function chainScript(ch: ChainDrive, no: number | undefined, ref: (id: string) => string): string {
  const idle = new Set(ch.idlers ?? []);
  const own = (w: ChainWheel) => [...(w.own?.d ? [`d ${fmt(w.own.d, 6)}`] : []), ...(w.own?.z ? [`z ${w.own.z}`] : []), ...(w.own?.gap !== undefined ? [`mezera ${fmt(w.own.gap, 6)}`] : [])].map((x) => ` ${x}`).join("");
  if (ch.typed) {
    const head = ch.smooth ? (ch.smooth.v ? `řemen klínový ${ch.label}` : `řemen plochý ${fmt(ch.smooth.b, 4)}x${fmt(ch.smooth.t, 4)}`) : `${ch.kind === "chain" ? "řetěz" : "řemen"} ${ch.label}`;
    const wheels = [...ch.wheels.filter((w) => !idle.has(w.comp)).map((w) => `${ref(w.comp)}${own(w)}`), ...ch.wheels.filter((w) => idle.has(w.comp)).map((w) => `napínák ${ref(w.comp)} ${w.out ? "zvenku" : "zevnitř"}${own(w)}`)];
    return [`sestava ${head}`, ...(no ? [`vazba ${no}`] : []), ...wheels, ch.smooth ? `řemenů ${ch.links.length} délka ${fmt(ch.pitch, 6)}` : `článků ${ch.links.length}`, ...(ch.keep && !ch.smooth ? ["držet fáze"] : [])].join(" ");
  }
  const main = ch.wheels.filter((w) => !idle.has(w.comp)).map((w) => ref(w.comp));
  return [`sestava řetěz ${no ? `vazba ${no}` : main.join(" ")}`, ...ch.wheels.filter((w) => idle.has(w.comp)).map((w) => `napínák ${ref(w.comp)} ${w.out ? "zvenku" : "zevnitř"}`), `článků ${ch.links.length}`, ...(ch.keep ? ["držet fáze"] : [])].join(" ");
}

/** souhrn studie: o kolik řetěz ujede po dráze a jak při tom mění přebytek (napínák, posuvná osa) */
export function chainMotionLines(res: { steps: { place: Record<string, Placement>; turned?: Record<string, number> }[]; collisionsChecked: boolean }, doc: Pick<CadDoc, "chains">): string[] {
  return (doc.chains ?? []).flatMap((ch) => {
    const fr = res.steps.map((s) => chainFrame(ch, (id) => s.place[id]));
    if (!fr.length || fr.some((f) => !f)) return [tr("✗ {0}: v pohybu dráhu kolem kol nejde vést", chainLabel(ch))];
    let a = fr[0]!.gap[0];
    const a0 = a;
    res.steps.forEach((s, i) => {
      if (!i) return;
      const d = wrapPi(fr[i]!.gap[0] - a);
      const full = (s.turned?.[ch.wheels[0].comp] ?? 0) * (1 / DEG);
      a += full > Math.PI ? Math.sign(d || 1) * full : d;
    });
    const slack = fr.map((f) => beltLength(ch) - f!.path.total * ch.pitch);
    const [lo, hi] = [Math.min(...slack), Math.max(...slack)];
    const w0 = ch.wheels[0];
    const gone = mm(w0.z ? ((a - a0) * w0.z * ch.pitch) / TAU : (a - a0) * w0.r);
    const over = hi - lo > 0.01 ? `${mm(lo)} … ${mm(hi)}` : mm(lo);
    if (ch.smooth) {
      const move = Math.max(...fr.map((f) => staleOf(ch, f!)));
      return [
        tr("{0}: na konci posunuto po dráze o {1} mm (bez prokluzu) · přebytek délky {2} mm", chainLabel(ch), gone, over),
        ...(move > 0.01 ? [tr("⚠ {0}: kola se v pohybu vzájemně posunou o {1} mm, tvar řemene zůstává z výchozí polohy", chainLabel(ch), mm(move))] : []),
      ];
    }
    return [
      tr("{0}: článků {1} jde s koly, na konci posunuto po dráze o {2} mm · přebytek délky {3} mm{4}", chainLabel(ch), ch.links.length, mm(((a - a0) * ch.wheels[0].z * ch.pitch) / TAU), hi - lo > 0.01 ? `${mm(lo)} … ${mm(hi)}` : mm(hi), res.collisionsChecked ? tr(" · články se na kolize kontrolují proti okolí, ne mezi sebou a s vlastními koly") : ""),
    ];
  });
}
