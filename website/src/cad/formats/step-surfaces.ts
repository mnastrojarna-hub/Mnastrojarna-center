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
import { noteBug } from "../w28hlaseni/quiet";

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

export type StepSurfaceFix = {
  shape: r.AnyShape;
  /** vřetenové anuloidy zapsané jako rotační plocha s kružnicí / jako koule */
  tori: number;
  spheres: number;
};

/** konec sekce (další hlavička „Jméno N“) */
const sectionEnd = (lines: string[], from: number) => {
  let i = from;
  while (i < lines.length && !/^[A-Z][A-Za-z0-9]+ \d+\s*$/.test(lines[i])) i++;
  return i;
};

/**
 * Tvar, který zapisovač STEP zapíše přesně, nebo null (není co měnit / nejde to bezpečně). Vstupní tvar se nemění; vrácený
 * tvar patří volajícímu (uvolnit `delete()`). Jediná úprava textu BREP: záznam vřetenového anuloidu v sekci Surfaces se
 * nahradí rotační plochou s tvořicí kružnicí (u R = 0 koulí) – `exactTorusEntry`; indexy ploch, p-křivky, 3D křivky,
 * tolerance i topologie zůstanou.
 */
export function exactStepSurfaces(shape: r.AnyShape): StepSurfaceFix | null {
  const o = r.getOC() as unknown as { BRepToolsWrapper: { Write(s: unknown): string; Read(t: string): { IsNull(): boolean } } };
  let text: string;
  try {
    text = o.BRepToolsWrapper.Write(shape.wrapped);
  } catch (bug0) {
    noteBug(bug0, "step-surfaces.exactStepSurfaces");
    return null;
  }
  const lines = text.split("\n");
  const iS = lines.findIndex((l) => /^Surfaces \d+\s*$/.test(l));
  if (iS < 0) return null;
  const iSe = sectionEnd(lines, iS + 1);
  // záznam anuloidu „5 …“ je jeden řádek – bez něj se plochy nerozebírají
  if (!lines.slice(iS + 1, iSe).some((l) => /^5 /.test(l))) return null;
  const entries = splitSurfaces(lines.slice(iS + 1, iSe).join(" ").split(/\s+/).filter(Boolean), Number(lines[iS].trim().split(/\s+/)[1]));
  if (!entries) return null;
  let tori = 0;
  let spheres = 0;
  const surfLines = entries.map((tok) => {
    const ex = exactTorusEntry(tok);
    if (ex === null) return tok.join(" ");
    if (ex.startsWith("4 ")) spheres++;
    else tori++;
    return ex;
  });
  if (!tori && !spheres) return null;
  const out = [...lines.slice(0, iS + 1), ...surfLines, ...lines.slice(iSe)];
  try {
    const raw = o.BRepToolsWrapper.Read(out.join("\n"));
    if (!raw || raw.IsNull()) return null;
    return { shape: r.cast(raw as never) as r.AnyShape, tori, spheres };
  } catch (bug0) {
    noteBug(bug0, "step-surfaces.exactStepSurfaces.2");
    return null;
  }
}
