/**
 * Soukolí → existující textové příkazy (žádná nová operace): dva díly s prvkem ozubení, sestava, vložení obou komponent
 * a vazba Ozubení / Hřeben. GUI skript spustí přes `runText`, textový příkaz `soukolí` ho znovu rozebere.
 */
import { fmt } from "./common";
import { kindOfExt } from "./registry";
import type { GearData, Lang, PairResult, PairWheel } from "./types";
import { noteBug } from "../w28hlaseni/quiet";

const q = (s: string) => `"${s.replace(/"/g, "'")}"`;
const n6 = (v: number) => fmt(v, 6);

/** `klíč=hodnota` jen pro klíče, které se liší od výchozích hodnot druhu */
export function gearKeyValues(ext: string, data: GearData): string {
  const def = kindOfExt(ext);
  const base: GearData = def ? def.defaults() : {};
  const out: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null || JSON.stringify(v) === JSON.stringify(base[k])) continue;
    if (typeof v === "number") out.push(`${k}=${n6(v)}`);
    else if (typeof v === "boolean") out.push(`${k}=${v}`);
    else if (typeof v === "string") out.push(`${k}=${/^[\w.+-]+$/.test(v) ? v : q(v)}`);
    else if (Array.isArray(v) && v.every((x) => typeof x === "number")) out.push(`${k}=${v.map((x) => n6(x as number)).join(";")}`);
    else out.push(`${k}=${JSON.stringify(v)}`);
  }
  return out.join(" ");
}

/** název prvku kola v historii */
export function wheelFeatureName(w: PairWheel): string {
  const def = kindOfExt(w.ext);
  return def ? def.name(def.read({ ...def.defaults(), ...w.data })) : w.name;
}

/**
 * Příkazy pro vyřešené soukolí, jeden na řádek (neplatné soukolí → prázdný seznam). Příkazy jsou v češtině – rozbor textu
 * přijímá česká slova v každém jazyce rozhraní; `lang` je vyhrazeno pro budoucí lokalizované výpisy.
 */
export function pairScript(res: PairResult, lang: Lang = "cs", o: { fresh?: boolean; frame?: boolean } = {}): string[] {
  void lang;
  // QA3-B06 (vlna 24): průvodce v GUI zakládá VŽDY nové dokumenty (volba `nový`) – stejnojmenný otevřený díl / sestava
  // z dřívějšího soukolí se nepřevezme ani nepřepíše; `vložit` najde díly tohoto běhu (mají přednost). Text `soukolí` beze změny
  // (opakovaný běh skriptu záložky převezme – pravidlo cad/engine/runs.ts).
  const nw = o.fresh ? " nový" : "";
  if (!res.ok) return [];
  const [a, b] = res.wheels;
  const lines: string[] = [];
  for (const w of [a, b]) {
    const kv = gearKeyValues(w.ext, w.data);
    lines.push(`nový díl ${q(w.name)}${nw}`, `prvek ${w.ext}${kv ? ` ${kv}` : ""} name=${q(wheelFeatureName(w))}`);
  }
  const frame = o.frame ? frameLines(res, nw) : null;
  if (frame) lines.push(...frame.parts);
  lines.push(`nová sestava ${q(res.asmName)}${nw}`);
  res.wheels.forEach((w, i) => {
    const p = res.placement[i];
    const rot = p.rot.some((v) => Math.abs(v) > 1e-9) ? ` otočení ${p.rot.map(n6).join(" ")}` : "";
    lines.push(`vložit ${q(w.name)} v ${p.at.map(n6).join(" ")}${rot}`);
  });
  const m = res.mate;
  // bez díry („Ø0“ nebo prázdná plocha) by vazba skončila chybou „nic neodpovídá“ – sestava pak zůstane bez vazby
  const usable = (f: string) => !!f && !/^Ø0(?:[.,]0*)?$/.test(f);
  if (usable(m.faceA) && usable(m.faceB)) {
    if (m.kind === "rack") lines.push(`sestava vazba hřeben ${q(a.name)} ${m.faceA} ${q(b.name)} ${m.faceB} modul ${fmt(m.module ?? 1, 9)} zuby ${m.teeth?.[0] ?? 1}`);
    else lines.push(`sestava vazba ozubení ${q(a.name)} ${m.faceA} ${q(b.name)} ${m.faceB} ${m.teeth ? `zuby ${m.teeth[0]} ${m.teeth[1]}` : `poměr ${n6(m.ratio ?? 1)}`}${m.flip ? (a.ext === "gear.worm" ? " obráceně" : " vnitřní") : ""}`);
    if (frame) lines.push(...frame.asm);
  }
  return lines;
}

/** průměr z pravidla plochy „Ø20“ / „Ø12,5“ (0 = žádná díra) */
const boreOf = (face: string) => {
  const m = /^Ø([\d.,]+)$/.exec(face);
  return m ? Number(m[1].replace(",", ".")) || 0 : 0;
};

/**
 * QA3-U07: uložení kol pro pohybovou studii – ke každému válcovému kolu s dírou čep (díl „Čep …“: válec o 0,2 mm užší
 * než díra, souosý s dírou a stejně dlouhý jako kolo – díra válcových kol leží v z 0…b), vložený ve stejné poloze jako
 * kolo a ukotvený, a vazba Závěs díra kola ↔ čep. Soukolí pak má jeden stupeň volnosti a motor jde přidat rovnou na
 * Závěs pastorku. Kuželová a hypoidní kola mají díru jinde než v z 0…b (vrchol kužele) – u nich čep nevzniká a pohybový
 * panel ukáže další krok ručně (rám, Ukotvit, Závěs). Vlna 24 kolo 8 (xb): šnekové kolo má díru v z 0…b jako válcová
 * kola (čep), šnek dostane ložisko na čepu hřídele (wormBearing).
 */
const CYL_EXTS = new Set(["gear.spur", "gear.helical", "gear.herringbone", "gear.wormwheel", "gear.sprocket", "gear.pulley"]);
/** kola se stejným smyslem otáčení, která mají obě díru (řetěz, řemen, levý šnek) – vnitřní ozubení díru věnce nemá */
const SAME_TURN = new Set(["gear.worm", "gear.sprocket", "gear.pulley"]);
function frameLines(res: PairResult, nw: string): { parts: string[]; asm: string[] } {
  const parts: string[] = [];
  const asm: string[] = [];
  const faces = [res.mate.faceA, res.mate.kind === "rack" || (res.mate.flip && !SAME_TURN.has(res.wheels[0].ext)) ? "" : res.mate.faceB];
  res.wheels.forEach((w, i) => {
    // vlna 24 kolo 8 (xb, RES7-XV-PAIR08-POHYB): šnek – ložisko na čepu hřídele (viz wormBearing)
    if (w.ext === "gear.worm") {
      const wb = wormBearing(w, faces[i], res.placement[i], nw);
      if (wb) parts.push(...wb.parts), asm.push(...wb.asm);
      return;
    }
    if (!CYL_EXTS.has(w.ext)) return;
    const d = boreOf(faces[i]);
    const def = kindOfExt(w.ext);
    const b = widthOf(w);
    if (!(d > 1) || !(b > 0)) return;
    const pd = Math.round((d - 0.2) * 1000) / 1000;
    const pin = `Čep ${w.name}`;
    const p = res.placement[i];
    const rot = p.rot.some((v) => Math.abs(v) > 1e-9) ? ` otočení ${p.rot.map(n6).join(" ")}` : "";
    parts.push(`nový díl ${q(pin)}${nw}`, `válec ${n6(pd)} ${n6(b)} v 0 0 0`);
    asm.push(`vložit ${q(pin)} v ${p.at.map(n6).join(" ")}${rot}`, `sestava vazba ukotvit ${q(pin)}`);
    asm.push(`sestava vazba závěs ${q(w.name)} ${faces[i]} ${q(pin)} Ø${fmt(pd, 3).replace(".", ",")}`);
  });
  return { parts, asm };
}

/** šířka kola (b; šnekové kolo ji má jen v těle – `read().body.b`) */
function widthOf(w: PairWheel): number {
  const def = kindOfExt(w.ext);
  const all = { ...(def ? def.defaults() : {}), ...w.data };
  // řetězové kolo a řemenice: šířka vychází z řetězu / řemenu
  if (def && (w.ext === "gear.sprocket" || w.ext === "gear.pulley")) {
    const g = def.compute(def.read(all)) as { b?: number; B?: number };
    return Math.round((g.B ?? g.b ?? 0) * 1000) / 1000;
  }
  const b = Number(all.b);
  if (b > 0 || !def) return b;
  try {
    return Number((def.read(all) as { body?: { b?: number } }).body?.b) || 0;
  } catch (bug0) {
    noteBug(bug0, "pair-script.widthOf");
    return 0;
  }
}

/**
 * Vlna 24 kolo 8 (xb, RES7-XV-PAIR08-POHYB): uložení šneku pro pohybovou studii. Šnek nemá díru – plocha vazby ozubení je
 * čep hřídele „ØshaftD“ (místní z −shaftL…0 a L…L + shaftL, osa místní Z). Ložisko = trubka (vnitřní Ø o 0,2 mm větší
 * než čep, stěna max(1, m/2)) na čepu u začátku závitu, osová mezera 0,5 mm od čela závitu (bez dotyku), vložené ve stejné
 * poloze a natočení jako šnek a ukotvené; vazba Závěs čep šneku ↔ díra ložiska. Soukolí pak má jeden stupeň volnosti a
 * rotační motor jde přidat rovnou na šnek (`pohyb motor rotační "Šnek …" 0..90 kolize`).
 */
function wormBearing(w: PairWheel, face: string, p: PairResult["placement"][number], nw: string): { parts: string[]; asm: string[] } | null {
  const def = kindOfExt(w.ext);
  if (!def) return null;
  const i = def.read({ ...def.defaults(), ...w.data }) as { m?: number; shaftD?: number; shaftL?: number };
  const d = boreOf(face) || Number(i.shaftD) || 0;
  const sl = Number(i.shaftL) || 0;
  if (!(d > 1) || !(sl > 1)) return null;
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const di = r3(d + 0.2);
  const wall = Math.max(1, Math.round(5 * (Number(i.m) || 0)) / 10);
  const de = r3(d + 2 * wall);
  const gap = 0.5;
  const name = `Ložisko ${w.name}`;
  const rot = p.rot.some((v) => Math.abs(v) > 1e-9) ? ` otočení ${p.rot.map(n6).join(" ")}` : "";
  return {
    parts: [`nový díl ${q(name)}${nw}`, `trubka ${n6(de)} ${n6(di)} ${n6(r3(sl - gap))} v 0 0 ${n6(-sl)}`],
    asm: [`vložit ${q(name)} v ${p.at.map(n6).join(" ")}${rot}`, `sestava vazba ukotvit ${q(name)}`, `sestava vazba závěs ${q(w.name)} ${face} ${q(name)} Ø${fmt(di, 3).replace(".", ",")}`],
  };
}
