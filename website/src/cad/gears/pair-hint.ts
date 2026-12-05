/**
 * Vlna 24 kolo 8 (xb, RES7-XV-PAIR08-POHYB): přesný příkaz pro pohyb soukolí bez uložení.
 *
 * `soukolí šnek …` (bez volby `uložení`) vloží jen kola a vazbu Ozubení – šnek nemá osu, takže `pohyb motor rotační "Šnek …"`
 * končil ✗ „nemá vazbu Závěs“ bez cesty dál. Hláška motoru teď u komponenty s vazbou Ozubení / Hřeben řekne příkaz, který
 * pohyb umožní: u šnekového soukolí přesný řádek `soukolí šnek m … q … z1 … z2 … uložení` (z prvků obou kol – ověřeno
 * zpětným výpočtem soukolí: týž příkaz dá táž kola), u ostatních druhů obecný tvar s volbou `uložení`.
 */
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";
import { solvePair } from "./pair";
import type { GearData } from "./types";

const gearOf = (c: AsmComponent | undefined): { ext: string; data: GearData } | null => {
  if (!c || c.source.kind !== "part") return null;
  const f = c.source.doc.features.find((x) => x.type === "ext" && x.ext.startsWith("gear.") && !x.suppressed);
  return f && f.type === "ext" ? { ext: f.ext, data: (f.data ?? {}) as GearData } : null;
};
const numStr = (v: number) => String(Math.round(v * 1e6) / 1e6).replace(".", ",");
const same = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));

/** řádek `soukolí šnek … uložení`, který dá táž kola jako prvky šneku a kola; null = nejde zpětně odvodit */
export function wormPairCommand(worm: GearData, wheel: GearData): string | null {
  const base: GearData = { m: worm.m, q: worm.q, z1: worm.z1, z2: wheel.z };
  if (![base.m, base.q, base.z1, base.z2].every((v) => typeof v === "number" && v > 0)) return null;
  // volitelné řádky soukolí → hodnota z prvků (vůle soukolí = 2× vůle šneku)
  const opt: [string, unknown][] = [
    ["x", wheel.x],
    ["hand", worm.hand],
    ["alpha", worm.alpha],
    ["jn", typeof worm.jn === "number" ? worm.jn * 2 : undefined],
    ["L", worm.L],
    ["bore2", wheel.bore],
  ];
  const values: GearData = { ...base };
  const fits = (v: GearData) => {
    const res = solvePair({ kind: "worm", values: v });
    if (!res.ok) return false;
    const [a, b] = res.wheels;
    return ["m", "q", "z1", "L", "hand", "alpha", "jn", "shaftD", "shaftL"].every((k) => same(a.data[k], worm[k])) && ["z", "x", "bore", "aw"].every((k) => same(b.data[k], wheel[k]));
  };
  for (const [k, v] of opt) {
    if (fits(values)) break;
    if (v === undefined) continue;
    const res = solvePair({ kind: "worm", values });
    const [a, b] = res.wheels;
    const now = k === "x" ? b.data.x : k === "bore2" ? b.data.bore : k === "jn" ? (typeof a.data.jn === "number" ? a.data.jn * 2 : undefined) : a.data[k];
    if (!same(now, v)) values[k] = v;
  }
  if (!fits(values)) return null;
  const kv = Object.entries(values)
    .filter(([k]) => !(k in base))
    .map(([k, v]) => `${k}=${typeof v === "number" ? numStr(v) : String(v)}`);
  return [`soukolí šnek m ${numStr(Number(base.m))} q ${numStr(Number(base.q))} z1 ${base.z1} z2 ${base.z2}`, ...kv, "uložení"].join(" ");
}

/**
 * Doplněk hlášky „rotační motor potřebuje osu“ pro komponentu v soukolí (vazba Ozubení / Hřeben): přesný příkaz soukolí
 * s uložením (šnek), jinak obecný tvar. Prázdný řetězec = komponenta v soukolí není.
 */
export function gearMotorHint(d: CadDoc, comp: AsmComponent): string {
  const mates = (d.mates ?? []).filter((m) => !m.suppressed && (m.type === "gear" || m.type === "rack") && (m.a.compId === comp.id || m.b.compId === comp.id));
  if (!mates.length) return "";
  const byId = (id: string) => d.components?.find((c) => c.id === id);
  for (const m of mates) {
    const ga = gearOf(byId(m.a.compId));
    const gb = gearOf(byId(m.b.compId));
    if (!ga || !gb) continue;
    const worm = ga.ext === "gear.worm" ? ga : gb.ext === "gear.worm" ? gb : null;
    const wheel = ga.ext === "gear.wormwheel" ? ga : gb.ext === "gear.wormwheel" ? gb : null;
    const cmd = worm && wheel ? wormPairCommand(worm.data, wheel.data) : null;
    if (cmd) return tr(" · soukolí s uložením kol (ložisko šneku, čep kola a vazby Závěs) vytvoří příkaz: {0} – pak znovu pohyb motor rotační (kolize v polohách kroků: nejdřív pohyb kolize diskrétně)", cmd);
  }
  return tr(" · soukolí s uložením kol (čepy a vazby Závěs) vytvoří příkaz soukolí s volbou uložení, např. soukolí čelní m 2 z1 20 z2 60 uložení");
}
