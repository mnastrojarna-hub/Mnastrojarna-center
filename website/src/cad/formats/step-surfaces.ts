/**
 * Přesné plochy pro zápis STEP (vlna 24 kolo 8, xa – RES7-XV-KUZEL).
 *
 * Proč: zapisovač STEP (OCCT TopoDSToStep_MakeStepFace) neumí do souboru zapsat „vřetenový“ anuloid (velký poloměr menší
 * než malý – vzniká zaoblením hrany u špičky kužele, kde osa zaoblení leží blíž ose než poloměr zaoblení). Norma STEP pro
 * TOROIDAL_SURFACE chce velký poloměr větší než malý, takže zapisovač plochu převede na rotační plochu, jejíž tvořicí
 * kružnici NAHRADÍ APROXIMACÍ (ShapeConstruct ConvertCurveToBSpline, přesnost 1e-6 mm, neracionální B-splajn). Hrany
 * na ploše (šev, kružnice na krajích) pak od plochy v souboru leží až o ~4e-7 mm, čtečka tolerance odhadne z 23 bodů na
 * hranu a přesná kontrola (BRepCheck) mezi body najde víc → plocha vadná, i když model je přesně platný.
 *
 * Co se dělá: v textu BREP tvaru, který jde do zapisovače, se každý vřetenový anuloid nahradí TOUŽ plochou zapsanou
 * přesně – rotační plochou s tvořicí kružnicí (Geom_SurfaceOfRevolution z Geom_Circle). Parametrizace je shodná
 * (u = úhel otočení kolem osy, v = úhel na tvořicí kružnici), takže p-křivky, 3D křivky, tolerance i topologie zůstanou,
 * jak jsou. Zapisovač rotační plochu zapíše jako SURFACE_OF_REVOLUTION s CIRCLE – bez aproximace. Anuloid s nulovým
 * velkým poloměrem je koule téže parametrizace – zapíše se jako koule. Ostatní plochy beze změny.
 * Při čemkoli nečekaném (text se nerozdělí na záznamy, nenačte se) se vrátí null a zapíše se původní tvar.
 */
import * as r from "replicad";
import { edRecords, splitCurve2ds } from "./step-pcurves";

/** Záznamy 3D křivky (formát GeomTools_CurveSet, kompaktní) – počet čísel od pozice `i`; −1 = neznámý typ. */
function curve3dLen(tok: string[], i: number): number {
  const s = i;
  const num = () => Number(tok[i++]);
  switch (num()) {
    case 1: // přímka: bod, směr
      return i + 6 - s;
    case 2: // kružnice: osa (bod, směr, X, Y), poloměr
    case 4: // parabola: osa, ohnisková vzdálenost
      return i + 13 - s;
    case 3: // elipsa
    case 5: // hyperbola
      return i + 14 - s;
    case 6: {
      // Bézier: racionální, stupeň, póly (3 čísla, racionální 4)
      const rat = num();
      const deg = num();
      return i + (deg + 1) * (rat ? 4 : 3) - s;
    }
    case 7: {
      // B-splajn: racionální, periodický, stupeň, pólů, uzlů; póly; uzly (hodnota, násobnost)
      const rat = num();
      num();
      num();
      const np = num();
      const nk = num();
      return i + np * (rat ? 4 : 3) + nk * 2 - s;
    }
    case 8: {
      // oříznutá: u1 u2 + základní křivka
      i += 2;
      const n = curve3dLen(tok, i);
      return n < 0 ? -1 : i + n - s;
    }
    case 9: {
      // ekvidistanta: vzdálenost, směr + základní křivka
      i += 4;
      const n = curve3dLen(tok, i);
      return n < 0 ? -1 : i + n - s;
    }
    default:
      return -1;
  }
}

/** Záznam plochy (formát GeomTools_SurfaceSet, kompaktní) – počet čísel od pozice `i`; −1 = neznámý typ. */
function surfaceLen(tok: string[], i: number): number {
  const s = i;
  const num = () => Number(tok[i++]);
  switch (num()) {
    case 1: // rovina: osa (bod, směr, X, Y)
      return i + 12 - s;
    case 2: // válec: osa, poloměr
    case 4: // koule: osa, poloměr
      return i + 13 - s;
    case 3: // kužel: osa, poloměr, polovrcholový úhel
    case 5: // anuloid: osa, velký a malý poloměr
      return i + 14 - s;
    case 6: {
      // přímkové vysunutí: směr + křivka
      i += 3;
      const n = curve3dLen(tok, i);
      return n < 0 ? -1 : i + n - s;
    }
    case 7: {
      // rotační: bod a směr osy + křivka
      i += 6;
      const n = curve3dLen(tok, i);
      return n < 0 ? -1 : i + n - s;
    }
    case 8: {
      // Bézier: u-racionální, v-racionální, u-stupeň, v-stupeň; póly (3 čísla, racionální 4)
      const ur = num();
      const vr = num();
      const ud = num();
      const vd = num();
      return i + (ud + 1) * (vd + 1) * (ur || vr ? 4 : 3) - s;
    }
    case 9: {
      // B-splajn: u/v racionální, u/v periodický, u/v stupeň, u/v pólů, u/v uzlů; póly; u-uzly; v-uzly
      const ur = num();
      const vr = num();
      num();
      num();
      num();
      num();
      const nu = num();
      const nv = num();
      const nku = num();
      const nkv = num();
      return i + nu * nv * (ur || vr ? 4 : 3) + (nku + nkv) * 2 - s;
    }
    case 10: {
      // obdélníkově oříznutá: u1 u2 v1 v2 + základní plocha
      i += 4;
      const n = surfaceLen(tok, i);
      return n < 0 ? -1 : i + n - s;
    }
    case 11: {
      // ekvidistantní: vzdálenost + základní plocha
      i += 1;
      const n = surfaceLen(tok, i);
      return n < 0 ? -1 : i + n - s;
    }
    default:
      return -1;
  }
}

/** Rozdělení sekce Surfaces na záznamy (tokeny každého záznamu); null = nesedí počet nebo neznámý typ. */
export function splitSurfaces(tokens: string[], count: number): string[][] | null {
  const out: string[][] = [];
  let i = 0;
  for (let k = 0; k < count; k++) {
    const n = surfaceLen(tokens, i);
    if (n <= 0 || i + n > tokens.length) return null;
    out.push(tokens.slice(i, i + n));
    i += n;
  }
  return i === tokens.length ? out : null;
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const fmt = (v: number) => (Object.is(v, -0) ? "0" : String(v));

/**
 * Přesný zápis vřetenového anuloidu (záznam „5 …“ s velkým poloměrem menším než malý): rotační plocha s tvořicí kružnicí
 * téže parametrizace (OCCT Geom_ToroidalSurface: P(u,v) = O + (R + r·cos v)(cos u·X + sin u·Y) + r·sin v·Z), jako ji
 * staví zapisovač STEP – kružnice v rovině (X, Z) se středem O + R·X a Y = Z, osa rotace Z (u levotočivé soustavy −Z) –
 * jen bez aproximace kružnice. R = 0: koule téže parametrizace. Jiný záznam: null.
 */
export function exactTorusEntry(tok: string[]): string | null {
  if (tok[0] !== "5" || tok.length !== 15) return null;
  const n = tok.slice(1).map(Number);
  if (!n.every(Number.isFinite)) return null;
  const O: V3 = [n[0], n[1], n[2]];
  const Z: V3 = [n[3], n[4], n[5]];
  const X: V3 = [n[6], n[7], n[8]];
  const Y: V3 = [n[9], n[10], n[11]];
  const R = n[12];
  const rr = n[13];
  if (!(R < rr) || !(rr > 0)) return null;
  if (R <= 1e-12 * rr) return ["4", ...tok.slice(1, 13), tok[14]].join(" ");
  const direct = dot(cross(X, Y), Z) > 0;
  const axis = direct ? Z : (Z.map((x) => -x) as V3);
  const C: V3 = [O[0] + R * X[0], O[1] + R * X[1], O[2] + R * X[2]];
  const N = cross(X, Z);
  return [
    ["7", ...O, ...axis].map((x) => (typeof x === "number" ? fmt(x) : x)).join(" "),
    ["2", ...C, ...N, ...X, ...Z, rr].map((x) => (typeof x === "number" ? fmt(x) : x)).join(" "),
  ].join("\n");
}

/** 2π – perioda kružnice / elipsy (parametr = úhel) */
const TWO_PI = 2 * Math.PI;

/**
 * P-křivka posunutá v parametru: pc′(t) = pc(t + d) (formát GeomTools_Curve2dSet). Přímka: počátek P + d·D. Kružnice a
 * elipsa: d je násobek 2π → táž křivka (vrací se beze změny). B-splajn: uzly − d. Oříznutá / ekvidistanta: rekurzivně.
 * Jiný typ (Bézier, parabola, hyperbola): null.
 */
export function shiftCurve2d(tok: string[], d: number): string[] | null {
  const n = (i: number) => Number(tok[i]);
  switch (tok[0]) {
    case "1": {
      if (tok.length !== 5) return null;
      return ["1", fmt(n(1) + d * n(3)), fmt(n(2) + d * n(4)), tok[3], tok[4]];
    }
    case "2":
    case "3":
      return tok;
    case "7": {
      const rat = n(1);
      const np = n(4);
      const nk = n(5);
      const k0 = 6 + np * (rat ? 3 : 2);
      if (tok.length !== k0 + nk * 2) return null;
      const out = tok.slice();
      for (let k = 0; k < nk; k++) out[k0 + 2 * k] = fmt(n(k0 + 2 * k) - d);
      return out;
    }
    case "8": {
      const base = shiftCurve2d(tok.slice(3), d);
      return base && ["8", fmt(n(1) - d), fmt(n(2) - d), ...base];
    }
    case "9": {
      const base = shiftCurve2d(tok.slice(2), d);
      return base && ["9", tok[1], ...base];
    }
    default:
      return null;
  }
}

/** Záznamy sekce Curves (3D) – tokeny každé křivky; null = nesedí počet nebo neznámý typ. */
export function splitCurves3d(tokens: string[], count: number): string[][] | null {
  const out: string[][] = [];
  let i = 0;
  for (let k = 0; k < count; k++) {
    const n = curve3dLen(tokens, i);
    if (n <= 0 || i + n > tokens.length) return null;
    out.push(tokens.slice(i, i + n));
    i += n;
  }
  return i === tokens.length ? out : null;
}

export type StepSurfaceFix = {
  shape: r.AnyShape;
  /** vřetenové anuloidy zapsané jako rotační plocha s kružnicí / jako koule */
  tori: number;
  spheres: number;
  /** hrany na kružnici / elipse s rozsahem parametru posunutým o násobek 2π do [0, 2π) */
  ranges: number;
};

/** rozsah konce sekce (další hlavička „Jméno N“) */
const sectionEnd = (lines: string[], from: number) => {
  let i = from;
  while (i < lines.length && !/^[A-Z][A-Za-z0-9]+ \d+\s*$/.test(lines[i])) i++;
  return i;
};

/**
 * Tvar, který zapisovač STEP zapíše a čtečka přečte přesně, nebo null (není co měnit / nejde to bezpečně). Vstupní tvar
 * se nemění; vrácený tvar patří volajícímu (uvolnit `delete()`). Dvě úpravy textu BREP, geometrie ani topologie se nemění:
 *  1. vřetenový anuloid → rotační plocha s tvořicí kružnicí (koule) – `exactTorusEntry`;
 *  2. hrana na kružnici / elipse, jejíž rozsah parametru [a, b] neleží od [0, 2π) (zbytek švu koule po booleovské
 *     operaci, např. [7,72; 7,85]): STEP rozsah hrany nenese – čtečka ho spočte z vrcholů v [0, 2π) a p-křivku vyhodnotí
 *     v tomto parametru. U švu koule (p-křivka v = t − 2π) pak hrana leží v rovině parametrů mimo plochu, oprava drátu
 *     ji zahodí a plocha ztratí kus hranice (koule s otvorem přes šev: objem 790 místo 13 347 mm³, zaoblení koule: vadná
 *     plocha). Rozsah se posune o −2πk (3D křivka je periodická – tytéž body) a p-křivky hrany dostanou posunutou kopii
 *     (`shiftCurve2d`), takže hrana je v souboru táž a čtečka ji přečte se stejným parametrem.
 */
export function exactStepSurfaces(shape: r.AnyShape): StepSurfaceFix | null {
  const o = r.getOC() as unknown as { BRepToolsWrapper: { Write(s: unknown): string; Read(t: string): { IsNull(): boolean } } };
  let text: string;
  try {
    text = o.BRepToolsWrapper.Write(shape.wrapped);
  } catch {
    return null;
  }
  const lines = text.split("\n");
  let tori = 0;
  let spheres = 0;
  let ranges = 0;
  // --- 1. vřetenové anuloidy (záznam „5 …“ je jeden řádek – bez něj se plochy nerozebírají) ---
  const iS = lines.findIndex((l) => /^Surfaces \d+\s*$/.test(l));
  if (iS < 0) return null;
  const iSe = sectionEnd(lines, iS + 1);
  let surfLines: string[] | null = null;
  if (lines.slice(iS + 1, iSe).some((l) => /^5 /.test(l))) {
    const entries = splitSurfaces(lines.slice(iS + 1, iSe).join(" ").split(/\s+/).filter(Boolean), Number(lines[iS].trim().split(/\s+/)[1]));
    if (entries) {
      surfLines = entries.map((tok) => {
        const ex = exactTorusEntry(tok);
        if (ex === null) return tok.join(" ");
        if (ex.startsWith("4 ")) spheres++;
        else tori++;
        return ex;
      });
      if (!tori && !spheres) surfLines = null;
    }
  }
  // --- 2. rozsahy hran na periodických kuželosečkách mimo [0, 2π) ---
  const iC2 = lines.findIndex((l) => /^Curve2ds \d+\s*$/.test(l));
  const iC3 = lines.findIndex((l) => /^Curves \d+\s*$/.test(l));
  const iTS = lines.findIndex((l) => /^TShapes \d+\s*$/.test(l));
  const added2: string[] = [];
  const edits = new Map<number, string>();
  if (iC2 >= 0 && iC3 > iC2 && iTS > iC3) {
    const n2 = Number(lines[iC2].trim().split(/\s+/)[1]);
    const n3 = Number(lines[iC3].trim().split(/\s+/)[1]);
    const c2 = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
    const c3 = splitCurves3d(lines.slice(iC3 + 1, sectionEnd(lines, iC3 + 1)).join(" ").split(/\s+/).filter(Boolean), n3);
    const eds = c2 && c3 ? edRecords(lines, iTS + 1) : null;
    const shifted = new Map<string, number>();
    for (const ed of eds ?? []) {
      const reps = ed.reps.map((li) => ({ li, tk: lines[li].trim().split(/\s+/) }));
      const r3 = reps.filter((x) => x.tk[0] === "1" && x.tk.length === 5);
      if (r3.length !== 1) continue;
      const curve = c3![Number(r3[0].tk[1]) - 1];
      if (!curve || (curve[0] !== "2" && curve[0] !== "3")) continue;
      const a = Number(r3[0].tk[3]);
      const k = Math.floor((a + 1e-9) / TWO_PI);
      if (!Number.isFinite(k) || k === 0) continue;
      const d = k * TWO_PI;
      // všechny reprezentace hrany: 3D (rozsah), p-křivky (posunutá kopie + rozsah) – vše, nebo nic
      const plan = new Map<number, string>();
      let ok = true;
      const pcIdx = (raw: string): string | null => {
        const m = /^(\d+)(.*)$/.exec(raw);
        const idx = m ? Number(m[1]) : NaN;
        if (!(idx >= 1 && idx <= n2)) return null;
        const key = `${idx}:${k}`;
        if (!shifted.has(key)) {
          const tok = shiftCurve2d(c2![idx - 1].split(/\s+/), d);
          if (!tok) return null;
          if (tok.join(" ") === c2![idx - 1]) shifted.set(key, idx);
          else {
            added2.push(tok.join(" "));
            shifted.set(key, n2 + added2.length);
          }
        }
        return `${shifted.get(key)}${m![2]}`;
      };
      for (const { li, tk } of reps) {
        const shiftRange = (i: number) => {
          tk[i] = fmt(Number(tk[i]) - d);
          tk[i + 1] = fmt(Number(tk[i + 1]) - d);
        };
        if (tk[0] === "1" && tk.length === 5) shiftRange(3);
        else if (tk[0] === "2" && tk.length === 6) {
          const p = pcIdx(tk[1]);
          if (p === null) ok = false;
          else tk[1] = p;
          shiftRange(4);
        } else if (tk[0] === "3" && tk.length === 7) {
          const p1 = pcIdx(tk[1]);
          const p2 = pcIdx(tk[2]);
          if (p1 === null || p2 === null) ok = false;
          else [tk[1], tk[2]] = [p1, p2];
          shiftRange(5);
        } else if (tk[0] === "4" || tk[0] === "5" || tk[0] === "6" || tk[0] === "7") {
          continue; // spojitost, polygony sítě – zapisovač STEP je nečte
        } else {
          ok = false; // neznámý tvar záznamu – hrana zůstane beze změny
          continue;
        }
        plan.set(li, `${tk[0]}  ${tk.slice(1).join(" ")}`);
      }
      if (!ok) continue;
      for (const [li, l] of plan) edits.set(li, l);
      ranges++;
    }
  }
  if (!surfLines && !ranges) return null;
  for (const [li, l] of edits) lines[li] = l;
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (surfLines && i === iS + 1) {
      out.push(...surfLines);
      i = iSe - 1;
      continue;
    }
    if (added2.length && i === iC2) {
      out.push(`Curve2ds ${Number(lines[iC2].trim().split(/\s+/)[1]) + added2.length}`);
      continue;
    }
    if (added2.length && i === iC3) out.push(...added2);
    out.push(lines[i]);
  }
  try {
    const raw = o.BRepToolsWrapper.Read(out.join("\n"));
    if (!raw || raw.IsNull()) return null;
    return { shape: r.cast(raw as never) as r.AnyShape, tori, spheres, ranges };
  } catch {
    return null;
  }
}
