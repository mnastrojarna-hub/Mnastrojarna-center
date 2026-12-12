/**
 * Vlna 25 kolo 8 (jobfix, ver7 P3): zpětné čtení STL.
 *
 * Ověření kola 7 (přehrání): po `export stl` hlásil řádek předání HOTOVO, ale hlavička J `verified=0 export=unchecked` –
 * STL (síť) se jako jediný výstup modelu nekontroloval zpětným čtením, takže J ho nikdy nemohl uznat. Teď se zapsaná síť
 * přečte zpět (binární i textové STL, vlastní čtečka – nic z jádra), spočte se počet trojúhelníků, objem (Gaussova věta,
 * orientovaný) a obálka a porovnají se s přesným modelem jádra:
 *  - objem: síť je vepsaná do přesných ploch, odchylka do 2 % (+ 1 mm³) je zaokrouhlení teselace;
 *  - obálka: každý rozměr do 1 % (nejméně 0,05 mm);
 *  - síť bez trojúhelníků, se záporným objemem (obrácené normály) nebo mimo meze = ⚠ out.check-failed, výstup se nevydá za ověřený.
 * Výsledek jde do `check` souboru (řádek F `check=ok|fail`) – J `export` tak u STL vychází ze stejné kontroly jako u STEP.
 */
import { tr } from "../i18n";
import type { Vec3 } from "../types";

export type StlStats = { triangles: number; volume: number; bbox: [Vec3, Vec3] | null };

/** binární nebo textové STL → počet trojúhelníků, orientovaný objem [mm³], obálka */
export function stlStats(data: Uint8Array): StlStats {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const binN = data.byteLength >= 84 ? dv.getUint32(80, true) : -1;
  let vol = 0;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  const add = (a: number[], b: number[], c: number[]) => {
    n++;
    // orientovaný objem čtyřstěnu s počátkem
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (const p of [a, b, c])
      for (let k = 0; k < 3; k++) {
        if (p[k] < lo[k]) lo[k] = p[k];
        if (p[k] > hi[k]) hi[k] = p[k];
      }
  };
  if (binN >= 0 && 84 + binN * 50 === data.byteLength) {
    for (let i = 0; i < binN; i++) {
      const o = 84 + i * 50 + 12;
      const v = (j: number) => [dv.getFloat32(o + j * 12, true), dv.getFloat32(o + j * 12 + 4, true), dv.getFloat32(o + j * 12 + 8, true)];
      add(v(0), v(1), v(2));
    }
  } else {
    const text = new TextDecoder("latin1").decode(data);
    const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
    let m: RegExpExecArray | null;
    let cur: number[][] = [];
    while ((m = re.exec(text))) {
      cur.push([Number(m[1]), Number(m[2]), Number(m[3])]);
      if (cur.length === 3) {
        if (cur.every((p) => p.every(Number.isFinite))) add(cur[0], cur[1], cur[2]);
        cur = [];
      }
    }
  }
  return { triangles: n, volume: vol, bbox: n ? [lo, hi] : null };
}

export type StlCheck = { ok: boolean; text: string };

const f1 = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

/** porovnání sítě se souborem modelu (`model` = objem a obálka přesného tělesa jádra) */
export function stlCheck(data: Uint8Array, model: { volume: number; bbox: [Vec3, Vec3] } | null): StlCheck {
  const s = stlStats(data);
  if (!s.triangles || !s.bbox) return { ok: false, text: tr("STL zpětně přečten: síť nemá žádný trojúhelník") };
  if (!model) return { ok: false, text: tr("STL zpětně přečten ({0} trojúhelníků), ale model nemá změřený objem – porovnání nelze provést", s.triangles) };
  const dv = Math.abs(s.volume - model.volume);
  const vTol = Math.abs(model.volume) * 0.02 + 1;
  const sizeF = [0, 1, 2].map((k) => s.bbox![1][k] - s.bbox![0][k]);
  const sizeM = [0, 1, 2].map((k) => model.bbox[1][k] - model.bbox[0][k]);
  const bOk = [0, 1, 2].every((k) => Math.abs(sizeF[k] - sizeM[k]) <= Math.max(0.05, Math.abs(sizeM[k]) * 0.01) && Math.abs(s.bbox![0][k] - model.bbox[0][k]) <= Math.max(0.05, Math.abs(sizeM[k]) * 0.01));
  const pct = model.volume ? (dv / Math.abs(model.volume)) * 100 : 0;
  const box = sizeF.map(f1).join(" × ");
  if (s.volume <= 0) return { ok: false, text: tr("STL zpětně přečten: {0} trojúhelníků, objem sítě {1} mm³ není kladný (obrácené normály / otevřená síť)", s.triangles, f1(s.volume)) };
  if (dv > vTol || !bOk)
    return { ok: false, text: tr("STL zpětně přečten: {0} trojúhelníků, objem {1} mm³ (model {2} mm³, odchylka {3} %), obálka {4} mm (model {5} mm) – síť neodpovídá modelu", s.triangles, f1(s.volume), f1(model.volume), f1(pct), box, sizeM.map(f1).join(" × ")) };
  return { ok: true, text: tr("STL ověřen zpětným čtením: {0} trojúhelníků, objem {1} mm³ (model {2} mm³, odchylka {3} % – teselace), obálka {4} mm", s.triangles, f1(s.volume), f1(model.volume), f1(pct), box) };
}

/** kontrola zapsaného STL dílu proti přesnému modelu jádra (sestava / 2D: null = bez kontroly) */
export async function stlFileCheck(kernel: { build: (d: import("../types").CadDoc) => Promise<{ metrics: { volume: number; bbox: [Vec3, Vec3] } | null }> }, d: import("../types").CadDoc, data: Uint8Array): Promise<StlCheck | null> {
  if ((d.kind ?? "part") !== "part" || !d.features?.length) return null;
  let m: { volume: number; bbox: [Vec3, Vec3] } | null = null;
  try {
    m = (await kernel.build(d)).metrics;
  } catch {
    m = null;
  }
  return stlCheck(data, m && Number.isFinite(m.volume) && m.bbox ? m : null);
}
