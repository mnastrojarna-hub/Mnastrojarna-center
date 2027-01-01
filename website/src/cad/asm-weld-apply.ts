/**
 * U12: provedení `sestava svar …` / `sestava svary` nad sestavou (rozbor v asm-weld.ts). Značka se váže na dvojici komponent
 * nejvyšší úrovně; místo spoje (`at`) je v souřadnicích komponenty A, takže se značka na výkrese sestavy hýbe s ní.
 *
 * Dotyk: komponenty spoje musí být nejvýš `WELD_GAP_MAX` od sebe (vzdálenost těles v jádře, operace `clearance`) – jinak ✗ s
 * naměřenou vzdáleností (svar nespojuje díly, které se nedotýkají; nic se tiše nepřipojí). Bez jádra s vůlí (testovací prostředí
 * bez `env.clearance`) se dotyk neověří a protokol to řekne (⚠).
 * Místo spoje: zadaná hrana / plocha / vrchol komponenty A (střed hrany a její směr – jako prvek dílu Značka svaru), jinak
 * nejbližší body obou těles (místo dotyku).
 */
import { apply3, flattenAssembly, invertPlacement, rotMatrix, transformPoint, type FlatComponent } from "./assembly";
import { findComp, fmt, pt } from "./agent-asm";
import { ensureBuilt, faceInfo, partNames, pathNames, type AsmEnv, type AsmResult } from "./asm-agent";
import { asmWeldLine, asmWeldLines, checkAsmWeldAngle, mergeSym, WELD_DEFAULT, WELD_GAP_MAX, type AsmWeldCmd, type AsmWeldEnt } from "./asm-weld";
import { asmWeldAllIssues } from "./asm-weld-check";
import { symbolData, symbolText } from "./ext/weld-symbol";
import { tr } from "./i18n";
import { entKey } from "./mate-geo";
import type { PartFace } from "./mates";
import { uid, type AsmWeld, type CadDoc, type Vec3 } from "./types";
import { quiet } from "./w28hlaseni/quiet";

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const perp = (n: Vec3): Vec3 => unit(Math.abs(n[2]) < 0.9 ? cross(n, [0, 0, 1]) : cross(n, [1, 0, 0]));
const r4 = (v: Vec3): Vec3 => v.map((x) => Math.round(x * 1e4) / 1e4 + 0) as Vec3;
const entWord = (e: AsmWeldEnt["ent"]) => (e === "edge" ? tr("hranu") : e === "face" ? tr("plochu") : tr("vrchol"));

/** list komponenty A pro entitu (`@Díl` v podsestavě – název dílu na cestě) */
function leafOf(doc: CadDoc, compId: string, compName: string, ent: AsmWeldEnt): FlatComponent {
  const leaves = flattenAssembly(doc).filter((l) => l.path[0] === compId);
  if (!leaves.length) throw new Error(tr("svar: komponenta „{0}“ nemá díl", compName));
  const names = partNames(doc, leaves);
  const listed = names.map((n) => n.part || compName).join(", ");
  if (!ent.leaf) {
    if (leaves.length > 1) throw new Error(tr("svar: „{0}“ je podsestava – zadejte díl: {1}@<díl> (díly: {2})", compName, ent.label, listed));
    return leaves[0];
  }
  const f = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const exact = leaves.filter((_, i) => [names[i].part, names[i].part?.split(" › ").pop()].some((x) => x && f(x) === f(ent.leaf!)));
  const hits = exact.length === 1 ? exact : leaves.filter((l) => {
    const names = pathNames(doc, l.path);
    return f(names[names.length - 1] ?? "") === f(ent.leaf!) || f(names.slice(1).join("/")) === f(ent.leaf!);
  });
  if (hits.length !== 1) throw new Error(tr("svar: díl „{0}“ v komponentě „{1}“ {2} – díly: {3}", ent.leaf, compName, hits.length ? tr("není jednoznačný") : tr("není"), listed));
  return hits[0];
}

/** geometrie entity listu (souřadnice dílu) přes mezipaměť `env.geo` */
async function entGeo(env: AsmEnv, key: string, ent: AsmWeldEnt): Promise<PartFace | null> {
  if (ent.ent === "face") return faceInfo(env, key, ent.index);
  const k = entKey(key, { face: ent.index, ent: ent.ent });
  const hit = env.geo.get(k);
  if (hit) return hit;
  const g = env.mateEnt ? await env.mateEnt(key, ent.index, ent.ent).catch((bug0) => quiet(bug0, "asm-weld-apply.g", null)) : null;
  if (g) env.geo.set(k, g);
  return g;
}

/** bod, směr spoje a směr „ven“ entity (souřadnice dílu): střed hrany a tečna, střed plochy a normála, vrchol */
function anchorOfEnt(g: PartFace, ent: AsmWeldEnt["ent"]): { p: Vec3; dir: Vec3; out: Vec3 } {
  if (ent === "edge") {
    const pts = g.pts?.length ? g.pts : [g.origin];
    if (g.kind === "line" && pts.length >= 2) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      const dir = unit(sub(b, a));
      return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], dir, out: perp(dir) };
    }
    const m = Math.floor(pts.length / 2);
    const p = pts[m];
    const dir: Vec3 = pts.length >= 3 ? unit(sub(pts[Math.min(pts.length - 1, m + 1)], pts[Math.max(0, m - 1)])) : g.kind === "circle" ? perp(g.normal) : ([1, 0, 0] as Vec3);
    return { p, dir, out: g.kind === "circle" ? unit(sub(p, g.origin)) : perp(dir) };
  }
  if (ent === "face") {
    const out = unit(g.normal);
    return { p: g.origin, dir: perp(out), out };
  }
  return { p: g.origin, dir: [0, 0, 1], out: [1, 0, 0] };
}

/** obálka komponenty (všechny její díly) ve světě sestavy – kvádr z obálek dílů a jejich umístění */
async function worldBox(doc: CadDoc, compId: string, env: AsmEnv): Promise<[Vec3, Vec3] | null> {
  const leaves = flattenAssembly(doc).filter((l) => l.path[0] === compId);
  const built = await ensureBuilt(env, leaves);
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const l of leaves) {
    const bb = built.get(l.key)?.metrics?.bbox;
    if (!bb) continue;
    for (let i = 0; i < 8; i++) {
      const p = transformPoint(l.placement, [bb[i & 1][0], bb[(i >> 1) & 1][1], bb[(i >> 2) & 1][2]]);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
    }
  }
  return lo[0] <= hi[0] ? [lo, hi] : null;
}
/** vzdálenost bodu od kvádru (0 uvnitř) */
const boxDist = (p: Vec3, [lo, hi]: [Vec3, Vec3]) => Math.hypot(...([0, 1, 2] as const).map((k) => Math.max(lo[k] - p[k], 0, p[k] - hi[k])));

/** Provede příkaz značky svaru sestavy. */
export async function applyAsmWeld(d: CadDoc, cmd: AsmWeldCmd, env: AsmEnv): Promise<AsmResult> {
  if (d.kind !== "assembly") throw new Error(tr("značka svaru sestavy patří do sestavy – otevřený dokument „{0}“ není sestava (u dílu: prvek Svařenec → Značka svaru)", d.name));
  const list = d.asmWelds ?? [];
  // výpis přepočte pravidla značek (data z JSON / souboru, dotyk po změně polohy – vlna 24, kolo 6: R4O2-5, R4O2-6)
  if (cmd.k === "welds") return { doc: d, log: asmWeldLines(d), changed: false, codes: (await asmWeldAllIssues(d, env.clearance)).map((x) => ({ code: "asm.weld-invalid", args: [x.label, x.problems.join("; ")] })) };
  if (cmd.op === "edit" || cmd.op === "del") {
    const w = list[cmd.ref - 1];
    if (!w) throw new Error(tr("značka svaru {0} v sestavě není – {1}", cmd.ref, list.length ? tr("značky 1…{0} (sestava svary)", list.length) : tr("sestava zatím žádnou nemá")));
    if (cmd.op === "del") {
      const doc = { ...d, asmWelds: list.filter((x) => x !== w) };
      return { doc, log: [tr("✓ značka svaru {0} „{1}“ smazána", cmd.ref, w.name ?? tr("Svar {0}", cmd.ref))], changed: true };
    }
    const next: AsmWeld = { ...w, sym: mergeSym(w.sym, cmd.sym), ...(cmd.name ? { name: cmd.name } : {}) };
    checkAsmWeldAngle(next.sym); // VER6-SVAR-UHEL: `sestava svar 1 úhel 100` u značky ½V = ✗ (typ má uložená značka)
    const doc = { ...d, asmWelds: list.map((x) => (x === w ? next : x)) };
    return { doc, log: [tr("✓ značka svaru {0}", asmWeldLine(doc, next, cmd.ref - 1))], changed: true };
  }
  const A = findComp(d, cmd.a);
  const B = findComp(d, cmd.b);
  if (A.id === B.id) throw new Error(tr("svar: obě strany spoje jsou komponenta „{0}“ – svar spojuje dvě různé komponenty", A.name));
  const log: string[] = [];
  const sym = mergeSym(WELD_DEFAULT(), cmd.sym);
  checkAsmWeldAngle(sym);
  const toA = invertPlacement(A.placement);
  const toALocal = (p: Vec3) => r4(transformPoint(toA, p));
  const dirToA = (v: Vec3) => r4(unit(apply3(rotMatrix(toA.rotation), v)));

  // dotyk komponent: vzdálenost těles v jádře
  let contact: { p1?: Vec3; p2?: Vec3 } | null = null;
  if (env.clearance) {
    const res = await env.clearance({ doc: d, dist: [{ a: A.id, b: B.id, pose: 0 }] });
    const r = res.dist?.[0];
    if (!r) throw new Error(tr("svar: vzdálenost komponent „{0}“ a „{1}“ nejde zjistit (prázdné těleso?)", A.name, B.name));
    if (r.d > WELD_GAP_MAX) throw new Error(tr("svar: komponenty „{0}“ a „{1}“ se nedotýkají – vzdálenost {2}{3} mm (nejvýš {4} mm); přisuňte je vazbou nebo polohou", A.name, B.name, r.exact ? "" : "≥ ", fmt(r.d), WELD_GAP_MAX));
    contact = { ...(r.p1 ? { p1: r.p1 } : {}), ...(r.p2 ? { p2: r.p2 } : {}) };
    if (r.d > 1e-3) log.push(tr("ℹ mezera mezi komponentami {0} mm", fmt(r.d)));
  } else log.push(tr("⚠ dotyk komponent neověřen – jádro bez výpočtu vzdálenosti"));

  // místo spoje
  let at: AsmWeld["at"];
  let ref: string | undefined;
  if (cmd.ent) {
    const leaf = leafOf(d, A.id, A.name, cmd.ent);
    await ensureBuilt(env, [leaf]);
    const g = await entGeo(env, leaf.key, cmd.ent);
    if (!g) throw new Error(tr("svar: komponenta „{0}“ nemá {1} {2}", A.name, entWord(cmd.ent.ent), cmd.ent.label.replace(/@.*$/, "")));
    const loc = anchorOfEnt(g, cmd.ent.ent);
    const wp = transformPoint(leaf.placement, loc.p);
    const R = rotMatrix(leaf.placement.rotation);
    // hrana / vrchol spoje musí ležet u komponenty B (obálka B je větší než těleso – dál od obálky = určitě mimo spoj)
    if (cmd.ent.ent !== "face") {
      const bb = await worldBox(d, B.id, env);
      const pts = (cmd.ent.ent === "edge" && g.pts?.length ? (g.kind === "line" && g.pts.length === 2 ? Array.from({ length: 21 }, (_, i) => g.pts![0].map((x, k) => x + ((g.pts![1][k] - x) * i) / 20) as Vec3) : g.pts) : [g.origin]).map((p) => transformPoint(leaf.placement, p));
      const gap = bb ? Math.min(...pts.map((p) => boxDist(p, bb))) : 0;
      if (gap > WELD_GAP_MAX) throw new Error(tr("svar: {0} {1} komponenty „{2}“ neleží u komponenty „{3}“ (vzdálenost ≥ {4} mm) – vyberte hranu spoje obou dílů", entWord(cmd.ent.ent), cmd.ent.label, A.name, B.name, fmt(gap)));
    }
    at = { p: toALocal(wp), dir: dirToA(apply3(R, loc.dir)), out: dirToA(apply3(R, loc.out)) };
    ref = cmd.ent.label;
  } else if (contact?.p1) {
    const p = contact.p2 ? ([(contact.p1[0] + contact.p2[0]) / 2, (contact.p1[1] + contact.p2[1]) / 2, (contact.p1[2] + contact.p2[2]) / 2] as Vec3) : contact.p1;
    // směr spoje neznámý (jen bod dotyku): šipka kolmo ke spojnici středů komponent
    const ca = A.placement.position;
    const cb = B.placement.position;
    const axis = len(sub(cb, ca)) > 1e-9 ? unit(sub(cb, ca)) : ([0, 0, 1] as Vec3);
    at = { p: toALocal(p), dir: dirToA(perp(axis)), out: dirToA(axis) };
    log.push(tr("ℹ místo spoje = místo dotyku {0} – přesněji: hrana spoje (sestava svar … hrana E…)", pt(r4(p))));
  }
  const same = list.findIndex((w) => ((w.a === A.id && w.b === B.id) || (w.a === B.id && w.b === A.id)) && (w.ref ?? "") === (ref ?? ""));
  if (same >= 0) throw new Error(tr("svar: značka spoje „{0}“ × „{1}“{2} už je (č. {3}) – úprava: sestava svar {3} <volby>", A.name, B.name, ref ? ` ${ref}` : "", same + 1));
  const w: AsmWeld = { id: uid(), ...(cmd.name ? { name: cmd.name } : {}), a: A.id, b: B.id, ...(at ? { at } : {}), ...(ref ? { ref } : {}), sym };
  const doc: CadDoc = { ...d, asmWelds: [...list, w] };
  log.unshift(tr("✓ značka svaru {0} – výkres sestavy ji nakreslí šipkou ke spoji", asmWeldLine(doc, w, list.length)));
  if (!at) log.push(tr("⚠ bez místa spoje – výkres ji vypíše do seznamu svarů; zadejte hranu spoje: sestava svar {0} …", list.length + 1));
  return { doc, log, changed: true };
}

/** Text značky pro souhrn (GUI seznam): „Koutový a5 kolem“. */
export const asmWeldSymText = (w: AsmWeld) => symbolText(symbolData(w.sym));
