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
  // Vlna 27 (MG27-04): další kovy, plasty, dřevo, desky a stavební hmoty. Zdroje hustot: EN 1991-1-1 příloha A (sklo tabulové
  // 25 kN/m³, beton 24, železobeton 25, řezivo C24 4,2, D40 7,0, dřevotříska 7–8, MDF 8,0, litina 71–72,5, olovo, zinek),
  // Handbook of Finnish Plywood tab. 3-1 (bříza 680, jehličnatá 520 kg/m³), technický list Kronospan OSB 3 (600 kg/m³),
  // Engineering ToolBox (pryž tvrdá 1,2; EPS 15–30 kg/m³; rohož z minerální vlny 50; sádrokarton 800; PVC 1,39–1,42; cínový
  // bronz 8,8) a tabulky polotovarů plastů (PA6 1,14; PE-HD 0,95; PP 0,91; PMMA 1,19; PC 1,20; PTFE 2,18; ABS 1,05; PET 1,36).
  { id: "litina", get label() { return tr("Litina"); }, density: 7.2 },
  { id: "bronz", get label() { return tr("Bronz (cínový)"); }, density: 8.8 },
  { id: "olovo", get label() { return tr("Olovo"); }, density: 11.34 },
  { id: "zinek", get label() { return tr("Zinek"); }, density: 7.13 },
  { id: "pa6", get label() { return tr("PA6 (polyamid)"); }, density: 1.14 },
  { id: "pe-hd", get label() { return tr("PE-HD (polyetylen)"); }, density: 0.95 },
  { id: "pp", get label() { return tr("PP (polypropylen)"); }, density: 0.91 },
  { id: "pvc", get label() { return tr("PVC (tvrdé)"); }, density: 1.4 },
  { id: "pmma", get label() { return tr("PMMA (plexisklo)"); }, density: 1.19 },
  { id: "pc", get label() { return tr("PC (polykarbonát)"); }, density: 1.2 },
  { id: "ptfe", get label() { return tr("PTFE (teflon)"); }, density: 2.18 },
  { id: "abs", get label() { return tr("ABS (plast)"); }, density: 1.05 },
  { id: "pet", get label() { return tr("PET (plast)"); }, density: 1.36 },
  { id: "sklo", get label() { return tr("Sklo"); }, density: 2.5 },
  { id: "smrk", get label() { return tr("Smrk (jehličnaté řezivo C24)"); }, density: 0.42 },
  { id: "dub", get label() { return tr("Dub (tvrdé dřevo)"); }, density: 0.7 },
  { id: "osb", get label() { return tr("OSB (deska)"); }, density: 0.6 },
  { id: "preklizka", get label() { return tr("Překližka (bříza)"); }, density: 0.68 },
  { id: "preklizka-smrk", get label() { return tr("Překližka-smrk (jehličnatá)"); }, density: 0.52 },
  { id: "drevotriska", get label() { return tr("Dřevotříska"); }, density: 0.7 },
  { id: "mdf", get label() { return tr("MDF (deska)"); }, density: 0.8 },
  { id: "beton", get label() { return tr("Beton"); }, density: 2.4 },
  { id: "zelezobeton", get label() { return tr("Železobeton"); }, density: 2.5 },
  { id: "sadrokarton", get label() { return tr("Sádrokarton"); }, density: 0.8 },
  { id: "pryz", get label() { return tr("Pryž"); }, density: 1.2 },
  { id: "eps", get label() { return tr("EPS (pěnový polystyren)"); }, density: 0.02 },
  { id: "vata", get label() { return tr("Vata (minerální rohož)"); }, density: 0.05 },
  // MO28-09: niklové slitiny leteckých a energetických dílů – datové listy výrobce slitin (718: 8,19; 625: 8,44 g/cm³)
  { id: "in718", label: "Inconel 718 (2.4668)", density: 8.19 },
  { id: "in625", label: "Inconel 625 (2.4856)", density: 8.44 },
] as const;

/** výchozí třída – bez jiné volby; díl s ní a s nepoznaným označením má hustotu neznámou (cad/mass-model.ts) */
export const DEFAULT_MATERIAL = "ocel";
const ADDED_FROM = MATERIALS.findIndex((m) => m.id === "litina");
/** třída přidaná ve vlně 27: dřív se její označení počítalo mlčky jako ocel */
export const isDensityClass = (id: string): boolean => MATERIALS.findIndex((m) => m.id === id) >= ADDED_FROM;
/** hustota třídy v g/cm³ (neznámé id = výchozí třída, jako dřív) */
export const materialDensity = (id: string | undefined): number => (MATERIALS.find((m) => m.id === (id || DEFAULT_MATERIAL)) ?? MATERIALS[0]).density;

/** značka materiálu do razítka a kusovníku: bez poznámky katalogu o použití („1.7131 (16MnCr5) – vedení“ → „1.7131 (16MnCr5)“) */
export const sheetMaterial = (label: string): string => label.replace(/\s+[–-]\s.*$/, "");

/** Hmotnost v kg z objemu v mm³ a hustoty v g/cm³. */
export function massKg(volumeMm3: number, density: number) {
  return (volumeMm3 / 1000) * density / 1000;
}

/** formát čísla se zakládá jednou (`toLocaleString` ho zakládal u každého čísla znovu) */
const formats = new Map<number, Intl.NumberFormat>();
export function fmtNum(n: number, digits = 1) {
  let f = formats.get(digits);
  if (!f) formats.set(digits, (f = new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: digits, maximumFractionDigits: digits })));
  // MO28-111: hodnota, která se zaokrouhlí na nulu, se nepíše „-0,00“
  return f.format(Math.abs(n) < 0.5 / 10 ** digits ? 0 : n);
}
