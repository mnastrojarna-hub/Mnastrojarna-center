/**
 * Vlna 24 kolo 8 (xa) – synteticky poškozený soubor STEP pro testy brány exportu (✗ out.reload-invalid).
 *
 * Proč: testy „poctivého ✗“ dřív braly skutečný díl, jehož STEP po načtení přesnou kontrolou neprošel (setback, pak
 * zaoblený kužel). Jakmile zápis STEP takový díl opraví (kolo 8: zaoblený kužel ✓), test brány přijde o vstup. Brána se
 * proto zkouší na souboru, který je vadný ZÁMĚRNĚ a stále stejně: jedna rovná hrana (LINE mezi dvěma rovinami) dostane
 * místo přímky lomenou čáru (B-splajn 1. stupně, 45 pólů), jejíž sudé póly leží na přímce a liché jsou o `amp` mm
 * odsunuté kolmo od obou rovin. Čtečka STEP odhadne toleranci hrany z 23 vzorků v sudých pólech (odchylka 0 → 1e-7),
 * přesná kontrola (BRepCheck) mezi nimi najde odchylku `amp` → vadné plochy u té hrany. Těleso, objem a obálka zůstanou
 * (do ~1e-6 relativně) – je to přesně ta vada, kterou brána hlídá: soubor, jak ho načte příjemce, přesně neplatný.
 * Funguje na textu STEP ze zapisovače OCCT (EDGE_CURVE → SURFACE_CURVE → LINE, p-křivky na PLANE); jinak null.
 */

import type { KernelApi } from "../engine/kernel";

type Ent = { id: number; body: string };

const entities = (text: string): Map<number, Ent> => {
  const out = new Map<number, Ent>();
  const re = /#(\d+)\s*=\s*([\s\S]*?);\s*(?=#\d+\s*=|ENDSEC;)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) out.set(Number(m[1]), { id: Number(m[1]), body: m[2].replace(/\s+/g, " ").trim() });
  return out;
};

const refs = (s: string) => [...s.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));

const pointOf = (ents: Map<number, Ent>, vertex: number): [number, number, number] | null => {
  const v = ents.get(vertex)?.body;
  if (!v?.startsWith("VERTEX_POINT")) return null;
  const p = ents.get(refs(v)[0])?.body;
  const m = p && /^CARTESIAN_POINT\('[^']*',\(([^)]*)\)\)$/.exec(p);
  if (!m) return null;
  const c = m[1].split(",").map(Number);
  return c.length === 3 && c.every(Number.isFinite) ? [c[0], c[1], c[2]] : null;
};

/** STEP zapisuje reálná čísla s tečkou a exponentem „E“ (1.5E-02); celé číslo musí mít tečku */
const num = (x: number) => {
  const s = String(Number(x.toPrecision(15)));
  return /[.eE]/.test(s) ? s.replace("e", "E") : `${s}.`;
};

/**
 * Soubor STEP s jednou rovnou hranou mezi dvěma rovinami nahrazenou „cik-cak“ lomenou čarou (viz výše); null = v souboru
 * taková hrana není. `amp` = odsazení lichých pólů [mm].
 */
export function damageStepEdge(text: string, amp = 0.01): string | null {
  const iData = text.indexOf("DATA;");
  const iEnd = text.indexOf("ENDSEC;", iData);
  if (iData < 0 || iEnd < 0) return null;
  const ents = entities(text.slice(iData, iEnd + 7));
  const isPlanePcurve = (id: number) => {
    const b = ents.get(id)?.body ?? "";
    return b.startsWith("PCURVE") && (ents.get(refs(b)[0])?.body ?? "").startsWith("PLANE");
  };
  let maxId = 0;
  for (const id of ents.keys()) maxId = Math.max(maxId, id);
  for (const e of ents.values()) {
    const m = /^EDGE_CURVE\('[^']*',#(\d+),#(\d+),#(\d+),\.(T|F)\.\)$/.exec(e.body);
    if (!m) continue;
    const sc = ents.get(Number(m[3]));
    const sm = sc && /^SURFACE_CURVE\('[^']*',#(\d+),\(([^)]*)\),/.exec(sc.body);
    if (!sm) continue;
    const line = Number(sm[1]);
    if (!(ents.get(line)?.body ?? "").startsWith("LINE")) continue;
    const pcs = refs(sm[2]);
    if (pcs.length !== 2 || !pcs.every(isPlanePcurve)) continue;
    const a = pointOf(ents, Number(m[1]));
    const b = pointOf(ents, Number(m[2]));
    if (!a || !b) continue;
    const [s, t] = m[4] === "T" ? [a, b] : [b, a];
    const L = [t[0] - s[0], t[1] - s[1], t[2] - s[2]];
    const len = Math.hypot(L[0], L[1], L[2]);
    if (!(len > 1e-3)) continue;
    const l = L.map((x) => x / len);
    // kolmý směr, který není rovnoběžný s žádnou osou souřadnic (osové roviny kvádru opustí obě)
    const u = [1, 1, 1].map((x) => x / Math.sqrt(3));
    const d = u.map((x, i) => x - (u[0] * l[0] + u[1] * l[1] + u[2] * l[2]) * l[i]);
    const dn = Math.hypot(d[0], d[1], d[2]);
    if (!(dn > 1e-6)) continue;
    const p = d.map((x) => x / dn);
    const N = 44;
    const ids: number[] = [];
    const add: string[] = [];
    for (let k = 0; k <= N; k++) {
      const off = k % 2 ? amp : 0;
      const q = [0, 1, 2].map((i) => s[i] + (L[i] * k) / N + off * p[i]);
      ids.push(++maxId);
      add.push(`#${maxId} = CARTESIAN_POINT('',(${q.map(num).join(",")}));`);
    }
    const bs = ++maxId;
    const mult = [2, ...Array(N - 1).fill(1), 2];
    const knots = Array.from({ length: N + 1 }, (_, k) => num(k));
    add.push(`#${bs} = B_SPLINE_CURVE_WITH_KNOTS('',1,(${ids.map((i) => `#${i}`).join(",")}),.UNSPECIFIED.,.F.,.F.,(${mult.join(",")}),(${knots.join(",")}),.UNSPECIFIED.);`);
    // jen 3D křivka hrany: v SURFACE_CURVE odkaz na LINE → na lomenou čáru (p-křivky na rovinách čtečka spočte znovu)
    const scRe = new RegExp(`(#${sc!.id}\\s*=\\s*SURFACE_CURVE\\('[^']*',)#${line}\\b`);
    if (!scRe.test(text)) return null;
    const head = text.slice(0, iEnd).replace(scRe, `$1#${bs}`);
    return `${head}${add.join("\n")}\n${text.slice(iEnd)}`;
  }
  return null;
}

/**
 * Jádro pro testy, jehož zápis STEP (`exportFile(…, "step")`) vrátí soubor poškozený `damageStepEdge` – „vadný zapisovač“:
 * model je přesně platný, soubor po načtení ne → brána exportu musí dát ✗ out.reload-invalid (text, CLI, kontrola přesně
 * step). Ostatní operace beze změny. Soubor bez vhodné hrany = chyba testu (ne tichý průchod).
 */
export function damagedStepKernel<K extends Pick<KernelApi, "exportFile">>(k: K, amp = 0.01): K {
  const exportFile: KernelApi["exportFile"] = async (doc, format) => {
    const out = await k.exportFile(doc, format);
    if (format !== "step") return out;
    const dm = damageStepEdge(new TextDecoder().decode(new Uint8Array(out)), amp);
    if (!dm) throw new Error("damagedStepKernel: v souboru STEP není rovná hrana mezi rovinami");
    const enc = new TextEncoder().encode(dm);
    return enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength) as ArrayBuffer;
  };
  return { ...k, exportFile };
}
