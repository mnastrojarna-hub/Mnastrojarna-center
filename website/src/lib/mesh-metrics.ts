import { tr } from "@/cad/i18n";
/** Geometrické veličiny trojúhelníkové sítě (mm). Čisté funkce — testováno ve vitestu. */

export type RawMesh = { position: Float32Array | number[]; index?: Uint32Array | number[] | null };

export type Metrics = {
  size: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
  /** mm³ (absolutní hodnota — funguje i pro opačně orientované sítě) */
  volume: number;
  /** mm² */
  area: number;
  triangles: number;
};

export function meshMetrics(meshes: RawMesh[]): Metrics {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let vol = 0;
  let area = 0;
  let tris = 0;
  for (const m of meshes) {
    const p = m.position;
    for (let i = 0; i < p.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = p[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    const idx = m.index && m.index.length ? m.index : null;
    const n = idx ? idx.length : p.length / 3;
    let meshVol = 0;
    for (let t = 0; t + 2 < n; t += 3) {
      const a = (idx ? idx[t] : t) * 3;
      const b = (idx ? idx[t + 1] : t + 1) * 3;
      const c = (idx ? idx[t + 2] : t + 2) * 3;
      const ax = p[a], ay = p[a + 1], az = p[a + 2];
      const bx = p[b], by = p[b + 1], bz = p[b + 2];
      const cx = p[c], cy = p[c + 1], cz = p[c + 2];
      // objem: součet orientovaných čtyřstěnů s počátkem
      meshVol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      // plocha: |AB × AC| / 2
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      area += Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
      tris++;
    }
    vol += Math.abs(meshVol);
  }
  if (!Number.isFinite(min[0])) {
    return { size: [0, 0, 0], min: [0, 0, 0], max: [0, 0, 0], volume: 0, area: 0, triangles: 0 };
  }
  return {
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    min,
    max,
    volume: vol,
    area,
    triangles: tris,
  };
}

/** Hustoty v g/cm³. Popisek v jazyce v okamžiku čtení (getter) – CLI volí jazyk až po načtení modulu (kolo 17 S17-12: „class Ocel“ v EN). */
export const MATERIALS = [
  { id: "ocel", get label() { return tr("Ocel"); }, density: 7.85 },
  { id: "nerez", get label() { return tr("Nerez"); }, density: 7.95 },
  { id: "hlinik", get label() { return tr("Hliník"); }, density: 2.7 },
  { id: "mosaz", get label() { return tr("Mosaz"); }, density: 8.5 },
  { id: "med", get label() { return tr("Měď"); }, density: 8.96 },
  { id: "titan", get label() { return tr("Titan"); }, density: 4.43 },
  { id: "pom", get label() { return tr("POM (plast)"); }, density: 1.41 },
  { id: "1.2311", get label() { return tr("1.2311 (40CrMnMo7) – formy"); }, density: 7.85 },
  { id: "1.2343", get label() { return tr("1.2343 (X38CrMoV5-1) – kalená"); }, density: 7.8 },
  { id: "1.2738", get label() { return tr("1.2738 (40CrMnNiMo8-6-4)"); }, density: 7.85 },
  { id: "1.1730", get label() { return tr("1.1730 (C45U) – desky"); }, density: 7.85 },
  { id: "1.7131", get label() { return tr("1.7131 (16MnCr5) – vedení"); }, density: 7.85 },
  { id: "1.2516", get label() { return tr("1.2516 – vyhazovače"); }, density: 7.85 },
  // Q26-14d: rychlořezná ocel (HSS, HSS-E, HSS-E-PM, HS6-5-2 …) – hustota 8,1 g/cm³ (podle slitiny 8,0–8,2), ne 7,85 jako konstrukční ocel
  { id: "hss", get label() { return tr("HSS (rychlořezná ocel)"); }, density: 8.1 },
  // vlna 27 (UK27-05): skříň z šedé litiny a těsnění z pryže – dřív se vážily jako ocel
  { id: "litina", get label() { return tr("Litina"); }, density: 7.2 },
  { id: "pryz", get label() { return tr("Pryž"); }, density: 1.3 },
] as const;

/** značka materiálu do razítka a kusovníku: bez poznámky katalogu o použití („1.7131 (16MnCr5) – vedení“ → „1.7131 (16MnCr5)“) */
export const sheetMaterial = (label: string): string => label.replace(/\s+[–-]\s.*$/, "");

/** Hmotnost v kg z objemu v mm³ a hustoty v g/cm³. */
export function massKg(volumeMm3: number, density: number) {
  return (volumeMm3 / 1000) * density / 1000;
}

export function fmtNum(n: number, digits = 1) {
  return n.toLocaleString("cs-CZ", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
