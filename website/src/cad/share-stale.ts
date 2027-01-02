/**
 * Sdílený odkaz odpovídá poslednímu stavu (vlna 24, R20): odkaz je SNÍMEK dokumentu v okamžiku sdílení a sám se
 * neaktualizuje. Před předáním odkazu se snímek porovná s dokumentem: revize modelu (`modelRev` – bez náhodných id, stejný
 * model = stejná revize v prohlížeči i v CLI), výkresy a celý obsah dokumentu (bez evidence exportů a vložených dat importů,
 * která odkaz nese jinak). Rozdíl = „odkaz ukazuje starší stav – vytvořte nový“.
 *
 * Používají ho: `sdílet` / `odkaz` / `odkaz ověřit` (engine/ops/out.ts), konec běhu (engine/run.ts), window.mcad.share
 * (agent-api-host.ts) a dialog Sdílet v GUI (components/cad/share-dialog.tsx – dřív odeslaný odkaz téhož dokumentu).
 */
import { docSig } from "./engine/doc-sig";
import { modelRev } from "./engine/result-key";
import { pruneUnderlays } from "./sketch-underlay";
import { tr } from "./i18n";
import type { CadDoc } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

/**
 * snímek dokumentu v odkazu: revize modelu, otisk výkresů, otisk celého obsahu a otisk údajů dokumentu mimo geometrii
 * (`meta`: název, materiál, vlastnosti, popisy a úpravy ploch, barvy – vlna 24 kolo 4, OPP2-15; starší snímek ho nemá)
 */
export type ShareSnap = { rev: string; drawings: string; sig: string; meta?: string };

/** údaje dokumentu mimo geometrii a výkresy – bez značek původu („by“, materialBy, nameBy) a prázdných hodnot */
function metaOf(doc: CadDoc): unknown {
  const clean = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(clean);
    if (!v || typeof v !== "object") return v;
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (k === "by" || x === undefined || x === null || x === "" || (Array.isArray(x) && !x.length)) continue;
      o[k] = clean(x);
    }
    return o;
  };
  return clean({ name: doc.name, material: doc.material, materialName: doc.materialName, density: doc.density, massEach: doc.massEach, props: doc.props, supply: doc.supply, color: doc.color, faceColors: doc.faceColors, functional: doc.functional });
}

/** obsah dokumentu, který odkaz nese (bez evidence exportů / chyb exportu a bez vložených dat importů) */
function content(doc: CadDoc): CadDoc {
  // jako embedBlobs bez dat: podklad smazané skici odkaz nenese, data importů jsou v odkazu zvlášť (`blobs`)
  const d = pruneUnderlays(doc) as CadDoc & { blobs?: unknown };
  const { blobs: _b, outputs: _o, exportFailures: _f, calcs: _c, ...rest } = d;
  void _b;
  void _c; // úloha výpočtu spočítaná po sdílení model nemění (AU28-15)
  void _o;
  void _f;
  // vlna 25 a15b: QR kód odkazu na listu (`výkres qr`, meta.qr) nese adresu TOHOTO odkazu – odkaz ho mít nemůže, změnou obsahu není
  // vlna 25 kolo 9 (msg, ver8 P3 „share.stale ×2 po výkres qr“): vyhodnocení listu po `výkres qr` přepočte otisk Chytrých kót
  // (`options.smartGen`) a sloučené kóty ztratí značku původu `by` – ani jedno příjemce nevidí, obsahem odkazu není
  const drawings = (rest as CadDoc).drawings?.map((s0) => (s0.meta && "qr" in s0.meta ? { ...s0, meta: Object.fromEntries(Object.entries(s0.meta).filter(([k]) => k !== "qr")) } : s0)).map(bookkeepingOff);
  // záznam posledního protokolu předání (`předat` po `sdílet` – běžné pořadí) není obsah: stav K POTVRZENÍ odkaz nese v kótách „?“
  const ds0 = (rest as CadDoc).dimSources;
  // integrace kola 17 (verd AG17-01 × brána QR): body předání K POTVRZENÍ (`held`) jsou evidence téhož `předat` – ne obsah;
  // jinak `předat` bez zadání sám zastará odkaz sdílený těsně před ním (QR NEOVĚŘEN, BLOKOVÁNO), w25int17/qr-held-stale
  const ds = ds0?.handover || ds0?.held ? { ...ds0, handover: undefined, held: undefined } : ds0;
  // evidence kót bez jediné kóty (vznikla jen kvůli záznamu předání) = žádná evidence – jako před `předat`
  const dimSources = ds && !Object.keys(ds.entries ?? {}).length && !Object.entries(ds).some(([k, v]) => k !== "v" && k !== "entries" && v !== undefined) ? undefined : ds;
  // deník zakázky (job) se doplňuje řádky běhu i po sdílení (export, předat) – průběh práce, ne obsah dokumentu v odkazu
  const { job: _j, autoJob: _a, ...body } = rest as CadDoc;
  void _j;
  void _a;
  return { ...body, ...(drawings ? { drawings } : {}), ...(ds0 ? { dimSources } : {}) } as CadDoc;
}

/** list bez údajů, které nejsou obsahem (otisk generování Chytrých kót, značka původu poznámek) */
function bookkeepingOff<S extends { options?: unknown; annotations?: unknown }>(s: S): S {
  const o = s.options as Record<string, unknown> | undefined;
  const anns = Array.isArray(s.annotations) ? (s.annotations as Record<string, unknown>[]) : null;
  const options = o && "smartGen" in o ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== "smartGen")) : o;
  const annotations = anns?.some((a) => a && typeof a === "object" && "by" in a) ? anns.map((a) => (a && typeof a === "object" && "by" in a ? Object.fromEntries(Object.entries(a).filter(([k]) => k !== "by")) : a)) : s.annotations;
  return options === o && annotations === s.annotations ? s : { ...s, options, annotations };
}

/** snímek dokumentu pro odkaz (při sdílení) – a stejně z dokumentu, který odkaz nese (ověření odkazu) */
export function shareSnap(doc: CadDoc): ShareSnap {
  const c = content(doc);
  // revize z mělké kopie: paměť otisku dílu je podle objektu dokumentu a běh může dokument doplnit na místě (stará revize)
  return { rev: modelRev({ ...doc }), drawings: docSig({ drawings: c.drawings ?? [] } as unknown as CadDoc), sig: docSig(c), meta: docSig(metaOf(doc) as CadDoc) };
}

/**
 * Co se od snímku změnilo (prázdné = odkaz ukazuje nynější stav). `loose` = snímek z dokumentu, který prošel odkazem
 * (JSON, převod verze při otevření): revize modelu, výkresy a údaje dokumentu (název, materiál, vlastnosti, popisy ploch),
 * ne otisk celého obsahu (vlna 24 kolo 4, OPP2-15 – dřív jen revize a výkresy: změna materiálu po sdílení prošla ✓).
 */
export function shareChanges(snap: ShareSnap, doc: CadDoc, o: { loose?: boolean } = {}): string[] {
  const now = shareSnap(doc);
  const metaSame = !snap.meta || now.meta === snap.meta;
  if (now.sig === snap.sig || (o.loose && now.rev === snap.rev && now.drawings === snap.drawings && metaSame)) return [];
  const out: string[] = [];
  if (now.rev !== snap.rev) out.push(tr("model {0} → {1}", snap.rev, now.rev));
  if (now.drawings !== snap.drawings) out.push(tr("výkres"));
  if (!metaSame) out.push(tr("údaje dokumentu – název, materiál, vlastnosti nebo popisy ploch"));
  if (!out.length) out.push(tr("údaje dokumentu"));
  return out;
}

/** text ⚠ share.stale (null = odkaz odpovídá dokumentu) */
export function shareStaleText(snap: ShareSnap | undefined, doc: CadDoc, o: { loose?: boolean } = {}): string | null {
  if (!snap) return null;
  const ch = shareChanges(snap, doc, o);
  if (!ch.length) return null;
  return tr("dokument „{0}“ se od sdílení změnil ({1}) – odkaz se sám neaktualizuje; vytvořte nový: sdílet", doc.name, ch.join(", "));
}

/* ───────────── GUI: dřív odeslaný odkaz dokumentu (jen v tomto prohlížeči) ───────────── */

const KEY = "mn-cad-share-last";
type Saved = { url: string; at: string; snap: ShareSnap };

function readAll(): Record<string, Saved> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Saved>;
    return v && typeof v === "object" ? v : {};
  } catch (bug0) {
    noteBug(bug0, "share-stale.readAll");
    return {};
  }
}
const docKey = (doc: Pick<CadDoc, "name" | "kind">) => `${doc.kind ?? "part"}:${doc.name}`;

/** zapamatuje odkaz, který uživatel z dialogu odeslal / zkopíroval (nejvýš 30 dokumentů) */
export function rememberSentLink(doc: CadDoc, url: string): void {
  try {
    const all = readAll();
    all[docKey(doc)] = { url, at: new Date().toISOString(), snap: shareSnap(doc) };
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete all[k];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch (bug0) {
    noteBug(bug0, "share-stale.rememberSentLink");
    /* bez úložiště prohlížeče se nic nepamatuje */
  }
}

/** dřív odeslaný odkaz dokumentu, který ukazuje starší stav (null = žádný nebo aktuální) */
export function staleSentLink(doc: CadDoc): { url: string; at: string; changes: string[] } | null {
  const s = readAll()[docKey(doc)];
  if (!s?.snap) return null;
  const changes = shareChanges(s.snap, doc);
  return changes.length ? { url: s.url, at: s.at, changes } : null;
}
