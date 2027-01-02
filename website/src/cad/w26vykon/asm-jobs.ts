/**
 * Export STEP, zpětná kontrola a přesná kontrola velké sestavy po dílech ve více CAD jádrech (vlna 26, A8).
 *
 * Dřív jedno jádro postavilo celou sestavu, zapsalo ji a hned vedle toho ji celou načetlo zpět – u stovek dílů došla paměť
 * (4 GB na jádro) a počítalo jen jedno jádro procesoru. Teď každý různý díl počítá pomocné jádro, které ho hned zahodí a po
 * ~120 MB dat se vymění za čerstvé; soubor se spojí jako text (step-merge.ts). Kontrola jede nad HOTOVÝM souborem: přečte se
 * z něj strom a umístění a každý díl se z něj vyřízne a změří v čerstvém jádře. Když se díl nevejde ani do prázdného jádra,
 * hláška řekne, že chybí paměť a u kterého dílu.
 *
 * Malé sestavy jdou beze změny dřívější cestou (`isBigAsm`). Modul je obal klienta jádra – menu, konzole, CLI i serve ho
 * používají, aniž by o něm věděly; průběh i Zrušit jdou stejnou cestou jako u jediného jádra.
 */
import { breathe } from "../w28rychlost/breathe";
import { lookOf, type Look } from "../asm-color";
import { springEffective } from "../asm-spring-geom";
import { flattenAssembly, MAX_DEPTH, placementMatrix, sourceKey, sourceName } from "../assembly";
import { blobRefsIn, blobSize } from "../blobs";
import type { KernelShapeStats } from "../export-verify";
import type { ProductSlices } from "../formats/step-tree";
import type { StepSplit } from "../formats/step-assembly";
import { joinSlices } from "../formats/step-tree";
import { tr } from "../i18n";
import { isOutOfMemory } from "../kernel-errors";
import { CadCancelled, type CadProgress, type KernelClient } from "../kernel-client";
import type { AsmComponent, CadDoc, ComponentSource, Vec3 } from "../types";
import { fileStatsKey, modelStatsKey, type StatsStore } from "../w27hlaseni31/part-stats";
import { EXACT_AUTO_FACES, EXACT_MAX_FACES, type ValidityResult } from "../validity";
import { readyOf, type ReadyBody } from "../w28rychlost/ready-body";
import { buildParts } from "../w28rychlost/build-parts";
import type { PartStore } from "../w28rychlost/part-store";
import { mergePart, mergeStep, type MergeChild, type MergeNode, type MergePart } from "./step-merge";

export type AsmWorkers = {
  /** kolik pomocných jader pustit na `parts` různých dílů (nejméně 1) */
  count(parts: number): number;
  make(): KernelClient;
  /** strom hotového souboru (prohlížeč ho čte v pomocném jádře, aby se rozhraní nezastavilo) */
  split(data: Uint8Array, k: () => KernelClient): Promise<StepSplit | null>;
  /**
   * málo různých dílů modelovaných v MCADu (VE28-13): hlavní jádro je má postavené, pomocná by je stavěla znovu (turbína s 19 díly
   * 2,5 minuty a 1,2 GB navíc) – zápis, míry modelu i zpětné čtení souboru pak počítá ono. Prohlížeč ne: hlavní jádro kreslí a odpovídá na myš.
   */
  own?: number;
  /** uklidí hotové soubory dílů – soubor sestavy je v tu chvíli v paměti několikrát (díly, celek, kopie s revizí) */
  tidy?(): void;
  /** po kolika bajtech dat dílů jádro vyměnit (výchozí 120 MB) */
  recycle?: number;
  /** i otevření velké sestavy ve více jádrech a v odlehčeném režimu (CLI; prohlížeč to dělá v import-watch.ts) */
  open?: boolean;
  /** kolik pomocných jader teď unese volná paměť pro stavbu `parts` dílů z postupu (CLI, 3470b995) */
  builders?(parts: number): number;
  /** díly postavené v dřívějším běhu (CLI: výstupní složka) */
  parts?: PartStore;
  /** míry dílů z dřívějšího běhu (CLI: výstupní složka) – přerušený export a jeho kontrola pokračují */
  stats?: StatsStore;
  /** pustí mezi krátkými kousky práce rozhraní ke slovu */
  pause?(): Promise<void>;
};

/** od kolika výskytů, různých dílů nebo dat se sestava počítá po dílech */
const BIG = { occurrences: 300, parts: 100, bytes: 32 * 1048576 };
const RECYCLE_BYTES = 120 * 1048576;

const sizeOf = (s: ComponentSource): number => {
  let n = 20_000;
  for (const r of blobRefsIn(s)) n += blobSize(r) ?? 0;
  return n;
};
type Leaf = { key: string; source: ComponentSource; name: string; count: number; /** barevná provedení (MG27-10) */ looks: Map<string, Look> };
const lookKey = (c: AsmComponent): string => JSON.stringify(lookOf(c));
/** klíč uzlu včetně barev dílů pod ním */
const variantKey = (c: AsmComponent): string => (c.source.kind === "asm" ? `[${(c.source.doc.components ?? []).map(variantKey).join(",")}]` : lookKey(c));

/** různé díly viditelných komponent (podsestavy rozložené) */
function leavesOf(doc: CadDoc): Map<string, Leaf> {
  const out = new Map<string, Leaf>();
  for (const f of flattenAssembly(doc)) {
    if (f.hidden) continue;
    let l = out.get(f.key);
    if (l) l.count++;
    else out.set(f.key, (l = { key: f.key, source: f.comp.source, name: f.comp.name?.trim() || sourceName(f.comp.source), count: 1, looks: new Map() }));
    l.looks.set(lookKey(f.comp), lookOf(f.comp));
  }
  return out;
}

/** viditelných kusů je dost už podle počtu – bez klíčů obsahu dílů (okno se ptá po každé změně sestavy) */
function manyShown(doc: CadDoc): boolean {
  let n = 0;
  const walk = (d: CadDoc, depth: number): boolean => depth <= MAX_DEPTH && (d.components ?? []).some((c) => !c.hidden && (c.source.kind === "asm" ? walk(c.source.doc, depth + 1) : ++n >= BIG.occurrences));
  return walk(doc, 0);
}

export function isBigAsm(doc: CadDoc): boolean {
  if (doc.kind !== "assembly" || !doc.components?.length) return false;
  if (manyShown(doc)) return true;
  const l = [...leavesOf(doc).values()];
  return l.length >= BIG.parts || l.reduce((s, x) => s + x.count, 0) >= BIG.occurrences || l.reduce((s, x) => s + sizeOf(x.source), 0) >= BIG.bytes;
}

type Part = { stats: KernelShapeStats; exactMax: number; full: boolean } | null;

const at = (m: readonly number[], v: Vec3): Vec3 => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
const SUMS = ["solids", "volume", "shells", "closedShells", "freeShells", "closedFree", "freeFaces", "free", "faces"] as const;

/** součet měr dílů v jejich umístění (obálka z rohů obálek dílů – model i soubor stejně) */
class Sum {
  s: KernelShapeStats = { solids: 0, volume: 0, bbox: [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]], shells: 0, closedShells: 0, freeShells: 0, closedFree: 0, freeFaces: 0, free: 0, valid: true, faces: 0, validExact: true };
  bad = 0;
  checked = 0;
  skipped = 0;
  add(p: KernelShapeStats, m: readonly number[] | null) {
    const s = this.s;
    for (const k of SUMS) s[k] += p[k];
    for (let i = 0; i < 8; i++) {
      const c: Vec3 = [p.bbox[i & 1][0], p.bbox[(i >> 1) & 1][1], p.bbox[(i >> 2) & 1][2]];
      const v = m ? at(m, c) : c;
      for (let j = 0; j < 3; j++) {
        s.bbox[0][j] = Math.min(s.bbox[0][j], v[j]);
        s.bbox[1][j] = Math.max(s.bbox[1][j], v[j]);
      }
    }
    if (p.valid === false) s.valid = false;
    else if (p.valid === null && s.valid) s.valid = null;
    const n = Math.max(1, p.solids);
    if (p.validExact === null) this.skipped += p.exactSkipped ?? n;
    else this.checked += n;
    this.checked += p.validExact === null ? (p.exactChecked ?? 0) : 0;
    if (p.validExact === false) this.bad += p.badFaces ?? 1;
  }
  done(): KernelShapeStats {
    const x = this.bad ? false : this.skipped ? null : true;
    return { ...this.s, validExact: x, ...(this.bad ? { badFaces: this.bad } : {}), ...(x === null && this.skipped ? { exactChecked: this.checked, exactSkipped: this.skipped } : {}) };
  }
}

export function withAsmWorkers<K extends KernelClient>(kernel: K, h: AsmWorkers): K {
  /** míry modelu dílu podle obsahu – přesná kontrola před exportem, export i zpětná kontrola je počítají jen jednou */
  const known = new Map<string, Part>();
  /** kde se ve spojeném souboru najde který díl (podle dat souboru) */
  const listeners = new Set<(p: CadProgress | null) => void>();
  let progress: CadProgress | null = null;
  let job: { stop: boolean; pool: Set<KernelClient> } | null = null;
  const emit = (p: CadProgress | null) => {
    progress = p;
    for (const l of listeners) l(p ?? kernel.progress());
  };
  /** hotová přesná tělesa dílů (ze souboru nebo z téhle relace): pomocné jádro těžký díl nestaví znovu z postupu (MT28-19: rám 220 s) */
  const ready = new Map<string, ReadyBody>();
  const learn = (key: string, b: ReadyBody | undefined) => void (b && ready.set(key, b));
  const hand = async (k: KernelClient, l: { key: string; source: ComponentSource }) => {
    const b = k === (kernel as KernelClient) ? undefined : ready.get(l.key);
    if (b) await k.asmKnow([{ key: l.key, source: l.source, ready: b }]);
  };
  const enough = (p: Part | undefined, exactMax: number, full: boolean) => p !== undefined && (p === null || (p.exactMax >= exactMax && (p.full || !full)));

  /** pustí `one` nad položkami ve více jádrech; `kind` = popis dílu do hlášky */
  async function run<T extends { name: string; bytes: number }>(op: string, items: T[], one: (k: KernelClient, x: T) => Promise<void>, own = false, { from = 0, all = items.length, count = 0 } = {}): Promise<void> {
    if (job) throw new Error(tr("Jiná úloha nad velkou sestavou ještě běží – počkejte na její konec, nebo ji zrušte."));
    const me = (job = { stop: false, pool: new Set<KernelClient>() });
    const t0 = Date.now();
    let done = 0;
    /** rozdělané díly od nejdéle počítaného: průběh ukazuje ten, na který se čeká (MT28-19), ne naposledy hotový */
    const now = new Map<string, number>();
    const show = (last: string) => {
      const [name, since] = now.entries().next().value ?? [last, Date.now()];
      emit({ op, phase: "feature", index: from + done - 1, total: all, name, type: "asm", startedAt: t0, featureAt: since });
    };
    // největší díly první – jádra pak skončí zhruba současně
    const queue = [...items].sort((a, b) => b.bytes - a.bytes);
    show(items[0]?.name ?? "");
    const worker = async () => {
      let k: KernelClient | null = null;
      let used = 0;
      let raw = "";
      const fresh = () => {
        if (own) return (k = kernel);
        if (k) {
          k.shutdown();
          me.pool.delete(k);
        }
        raw = "";
        used = 0;
        k = h.make();
        k.onRestart((_text, r) => void (raw = r));
        me.pool.add(k);
        return k;
      };
      try {
        for (let x = queue.shift(); x; x = queue.shift()) {
          if (me.stop) throw new CadCancelled();
          if (!k || (!own && used + x.bytes > (h.recycle ?? RECYCLE_BYTES))) fresh();
          used += x.bytes;
          now.set(x.name, Date.now());
          show(x.name);
          try {
            await one(k!, x);
          } catch (e) {
            if (me.stop) throw new CadCancelled();
            if (!raw) throw e; // běžná chyba operace, ne pád jádra
            // jádro spadlo: ještě jednou samo v prázdném jádře, pak pravdivá hláška
            fresh();
            used = x.bytes;
            try {
              await one(k!, x);
            } catch (e2) {
              if (me.stop) throw new CadCancelled();
              const why = raw as string;
              if (why && isOutOfMemory(why)) throw new Error(tr("Paměť: díl „{0}“ ({1} MB dat) se nevešel ani do prázdného CAD jádra (4 GB). Skryjte ho, nebo ho ve zdrojovém programu rozdělte.", x.name, Math.max(1, Math.round(x.bytes / 1048576))));
              throw e2;
            }
          }
          done++;
          now.delete(x.name);
          show(x.name);
        }
      } catch (e) {
        queue.length = 0;
        throw e;
      } finally {
        if (k && !own) {
          (k as KernelClient).shutdown();
          me.pool.delete(k);
        }
      }
    };
    try {
      const n = Math.max(1, Math.min(items.length, own ? 1 : count || h.count(items.length)));
      const res = await Promise.allSettled(Array.from({ length: n }, worker));
      if (me.stop) throw new CadCancelled();
      const bad = res.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (bad) throw bad.reason;
    } finally {
      for (const k of me.pool) k.shutdown();
      job = null;
      emit(null);
    }
  }

  /** díly drží hlavní jádro (jen modelované, bez dat ze souborů) */
  const isOwn = (l: Iterable<Leaf>): boolean => {
    const all = [...l];
    return all.length <= (h.own ?? 0) && all.every((x) => x.source.kind === "part" && !blobRefsIn(x.source).size);
  };

  /** strom viditelných komponent; díly bez tělesa a prázdné podsestavy se vynechají (jako při složení v jednom jádře) */
  function treeOf(doc: CadDoc, has: (key: string, vkey: string) => boolean): MergeNode {
    const memo = new Map<string, MergeNode>();
    const walk = (d: CadDoc, key: string, name: string, depth: number): MergeNode => {
      if (depth > MAX_DEPTH) throw new Error(tr("Sestava je zanořená příliš hluboko (nebo obsahuje sama sebe)."));
      const children: MergeChild[] = [];
      for (const c0 of d.components ?? []) {
        if (c0.hidden) continue;
        const c = springEffective(c0);
        const k = sourceKey(c.source);
        const nm = c.name?.trim() || sourceName(c.source);
        const vk = `${k}|${variantKey(c)}`;
        let node = memo.get(vk);
        if (!node) {
          node = { ...(c.source.kind === "asm" ? walk(c.source.doc, k, nm, depth + 1) : { key: k, name: nm }), vkey: vk };
          memo.set(vk, node);
        }
        if (node.children ? node.children.length : has(k, vk)) children.push({ name: nm, matrix: placementMatrix(c.placement), node });
      }
      return { key, name, children };
    };
    return walk(doc, "root", doc.name?.trim() || "Assembly", 0);
  }

  async function exportStep(doc: CadDoc): Promise<ArrayBuffer> {
    const leaves = leavesOf(doc);
    const got = new Map<string, MergePart>();
    let header = "";
    const refine = { edges: 0, pcurves: 0, before: 0, after: 0, c3: 0 };
    const items = [...leaves.values()].map((l) => ({ ...l, bytes: sizeOf(l.source) }));
    await run("export", items, async (k, l) => {
      await hand(k, l);
      const r = await k.asmPartJob(l.source, { step: true, looks: [...l.looks.values()] });
      if (!r?.step) {
        known.set(l.key, null);
        return;
      }
      const old = known.get(l.key);
      if (!enough(old, EXACT_AUTO_FACES, false)) known.set(l.key, { stats: r.stats, exactMax: EXACT_AUTO_FACES, full: false });
      const head = new TextDecoder("latin1").decode(r.step.subarray(0, Math.min(r.step.length, 8192)));
      const m = /pcurve-refine edges=(\d+) pcurves=(\d+) dev-before=([0-9.eE+-]+) dev-after=([0-9.eE+-]+) mm(?: curves3d=(\d+))?/.exec(head);
      if (m) {
        refine.edges += +m[1];
        refine.pcurves += +m[2];
        refine.before = Math.max(refine.before, +m[3]);
        refine.after = Math.max(refine.after, +m[4]);
        refine.c3 += +(m[5] ?? 0);
      }
      header ||= head.slice(0, head.indexOf("DATA;"));
      [...l.looks.keys()].forEach((look, i) => got.set(`${l.key}|${look}`, mergePart(r.steps?.[i] ?? r.step!, l.name)));
    }, isOwn(leaves.values()));
    if (!got.size) throw new Error(tr("Model je prázdný."));
    // pořadí dílů podle sestavy, ne podle toho, které jádro skončilo dřív – stejný model = stejné bajty
    const parts = new Map([...leaves.values()].flatMap((l) => [...l.looks.keys()].map((look) => `${l.key}|${look}`)).filter((k) => got.has(k)).map((k) => [k, got.get(k)!] as const));
    header = header.replace(/(FILE_NAME\s*\(\s*'(?:[^']|'')*'\s*,\s*')\d{4}-[^']*'/, "$12000-01-01T00:00:00'").replace(/,'MCAD pcurve-refine[^']*'/, "");
    // tentýž zápis jako markStepRefine (formats/step-pcurves.ts) – největší odchylka a součet hran přes díly
    if (refine.edges) header = header.replace(/FILE_DESCRIPTION\(\('(?:[^']|'')*'/, (s) => `${s},'MCAD pcurve-refine edges=${refine.edges} pcurves=${refine.pcurves} dev-before=${refine.before.toExponential(2)} dev-after=${refine.after.toExponential(2)} mm${refine.c3 ? ` curves3d=${refine.c3}` : ""}'`);
    h.tidy?.();
    await breathe();
    const tree = treeOf(doc, (_k, vk) => parts.has(vk));
    await breathe();
    const m = await mergeStep(tree, parts, {
      header: new TextEncoder().encode(`${header}DATA;\n`),
      tooBig: (mb) => new Error(tr("Paměť: soubor STEP celé sestavy by měl {0} MB, do paměti se vejde nejvýš {1} MB. Exportujte sestavu po podsestavách.", mb, 1900)),
      pause: h.pause,
    });
    return m.data.buffer as ArrayBuffer;
  }

  /** zpětná kontrola: strom a umístění ze souboru proti modelu, každý díl ze souboru změřený v čerstvém jádře */
  async function verify(doc: CadDoc, data: Uint8Array, full: boolean, exactMax: number): Promise<{ model: KernelShapeStats; file: KernelShapeStats }> {
    const leaves = leavesOf(doc);
    // model: míry z exportu; chybí-li (jiná mez, jiná relace), dopočítají se
    await modelStats([...leaves.values()], exactMax, full, "exportStats");
    h.tidy?.();
    let helper: KernelClient | null = null;
    let split: StepSplit | null;
    try {
      split = await h.split(data, () => (helper ??= h.make()));
    } finally {
      (helper as KernelClient | null)?.shutdown();
    }
    if (!split) throw new Error(tr("soubor neobsahuje strom sestavy"));
    const nodes = new Map(split.nodes.map((n) => [n.pd, n]));
    const read = new Map<number, KernelShapeStats>();
    const items = split.parts.map((p) => ({ name: p.name, pd: p.pd, part: p, bytes: p.slices ? p.slices.size : p.bytes.length }));
    await run("exportStats", items, async (k, x) => {
      const bytes = x.part.slices ? joinSlices(x.part.slices as ProductSlices, (s, e) => data.subarray(s, e)) : x.part.bytes;
      const key = h.stats ? fileStatsKey(bytes, exactMax, full) : "";
      const st = h.stats?.get(key) ?? (await k.stepStats(bytes, full, exactMax));
      read.set(x.pd, st);
      h.stats?.put(key, st);
    }, isOwn(leaves.values())); // jako u malé sestavy: soubor čte totéž jádro, má na to volné místo po stavbě
    /** míry výrobku ze souboru; díl z více těles je v souboru malá podsestava */
    const memo = new Map<number, KernelShapeStats | null>();
    const fileOf = (pd: number, depth = 0): KernelShapeStats | null => {
      if (memo.has(pd)) return memo.get(pd)!;
      let r = read.get(pd) ?? null;
      const n = nodes.get(pd);
      if (n && depth < MAX_DEPTH) {
        const s = new Sum();
        if (r) s.add(r, null);
        for (const c of n.children) {
          const k = fileOf(c.pd, depth + 1);
          if (k) s.add(k, c.matrix);
        }
        r = s.s.faces || s.s.volume ? s.done() : null;
      }
      memo.set(pd, r);
      return r;
    };
    const model = new Sum();
    const file = new Sum();
    let volOff = 0;
    let boxOff = 0;
    const bad: string[] = [];
    // MO28-51: ke jménu dílu i to, co nesedí – holé „neodpovídá: Skříň“ se nedalo dohledat
    const why = (n: string, a: KernelShapeStats, b: KernelShapeStats) =>
      `${n}“ (${a.solids !== b.solids || a.free !== b.free ? tr("těles {0} × {1}", a.solids, b.solids) : a.validExact === false || a.valid === false ? tr("díl je neplatný už v modelu, opravte ho") : b.validExact === false || b.valid === false ? tr("těleso v souboru je neplatné") : tr("objem {0} × {1} mm³", a.volume.toFixed(1), b.volume.toFixed(1))})`;
    // desítky tisíc výskytů: porovnání po kouscích, okno mezi nimi dostane slovo (VE28-02)
    const visit = async (n: MergeNode, pd: number, m: number[] | null, depth: number): Promise<void> => {
      await breathe();
      const f = nodes.get(pd);
      const kids = n.children ?? [];
      if (!f || f.children.length !== kids.length) throw new Error(tr("v podsestavě „{0}“ má soubor {1} výskytů, model {2}", n.name, f?.children.length ?? 0, kids.length));
      for (const [i, c] of kids.entries()) {
        if (i % 200 === 199) await breathe();
        const g = f.children[i];
        if (c.matrix.some((v, j) => Math.abs(v - g.matrix[j]) > (j > 11 ? 1e-5 + Math.abs(v) * 1e-9 : 1e-7))) throw new Error(tr("díl „{0}“ má v souboru jiné umístění než v modelu", c.name));
        const w = m ? mul(m, g.matrix) : g.matrix;
        if (c.node.children) {
          await visit(c.node, g.pd, w, depth + 1);
          continue;
        }
        const a = known.get(c.node.key)?.stats;
        const b = fileOf(g.pd);
        if (!a) continue;
        model.add(a, w);
        if (!b) {
          bad.push(`${c.name}“`);
          continue;
        }
        file.add(b, w);
        // odchylky dílů se sčítají v absolutní hodnotě – chyby dvou dílů se nesmí navzájem vyrušit
        const dv = Math.abs(a.volume - b.volume);
        const db = Math.max(...[0, 1].flatMap((s) => [0, 1, 2].map((j) => Math.abs(a.bbox[s][j] - b.bbox[s][j]))));
        volOff += dv;
        boxOff = Math.max(boxOff, db);
        if (a.solids !== b.solids || a.free !== b.free || dv > Math.max(1e-3, a.volume * 1e-4) || b.validExact === false || b.valid === false || a.validExact === false || a.valid === false) bad.push(why(c.name, a, b));
      }
    };
    await breathe();
    const tree = treeOf(doc, (k) => !!known.get(k));
    await breathe();
    if (split.roots.length !== 1) throw new Error(tr("soubor má {0} kořenových výrobků místo jednoho", split.roots.length));
    await visit(tree, split.roots[0], null, 0);
    await breathe();
    const ms = model.done();
    const fs = file.done();
    fs.volume = ms.volume + volOff;
    if (boxOff > 1e-9) fs.bbox = [ms.bbox[0], [ms.bbox[1][0] + boxOff, ms.bbox[1][1], ms.bbox[1][2]]];
    const where = [...new Set(bad)];
    return { model: ms, file: { ...fs, declaredPrecision: Math.max(0, ...[...read.values()].map((x) => x.declaredPrecision ?? 0)) || undefined, byParts: read.size, ...(where.length ? { where: where.slice(0, 5).map((x) => `„${x}`).join(", ") + (where.length > 5 ? " …" : "") } : {}) } };
  }

  async function modelStats(leaves: Leaf[], exactMax: number, full: boolean, op: string) {
    if (h.stats)
      for (const l of leaves) {
        const key = enough(known.get(l.key), exactMax, full) ? null : modelStatsKey(l.source, exactMax, full);
        const st = key ? h.stats.get(key) : undefined;
        if (st) known.set(l.key, { stats: st, exactMax, full });
      }
    const need = leaves.filter((l) => !enough(known.get(l.key), exactMax, full)).map((l) => ({ ...l, bytes: sizeOf(l.source) }));
    if (!need.length) return;
    await run(op, need, async (k, l) => {
      await hand(k, l);
      const r = await k.asmPartJob(l.source, { full, exactMax });
      known.set(l.key, r ? { stats: r.stats, exactMax, full } : null);
      const key = r && h.stats ? modelStatsKey(l.source, exactMax, full) : null;
      if (key) h.stats!.put(key, r!.stats);
    }, isOwn(leaves));
  }

  async function validity(doc: CadDoc, maxFaces = EXACT_MAX_FACES): Promise<ValidityResult> {
    const t0 = Date.now();
    const leaves = [...leavesOf(doc).values()];
    await modelStats(leaves, maxFaces, false, "validity");
    const s = new Sum();
    for (const l of leaves) {
      const p = known.get(l.key);
      if (p) for (let i = 0; i < l.count; i++) s.add(p.stats, null);
    }
    const r = s.done();
    const base = { faces: r.faces, solids: r.solids, badFaces: s.bad, ms: Date.now() - t0 };
    if (!r.faces) return { ...base, method: "none", valid: null, why: "empty" };
    if (s.bad) return { ...base, method: "exact", valid: false, checked: s.checked, skipped: s.skipped };
    if (s.skipped) return { ...base, method: "none", valid: null, why: "faces", checked: s.checked, skipped: s.skipped };
    return { ...base, method: "exact", valid: true, checked: s.checked, skipped: 0 };
  }

  /** díly velké sestavy k zobrazení: síť spočítá pomocné jádro a těleso zahodí; hlavní jádro zná jen zdroj (odlehčený režim) */
  async function openParts(parts: { key: string; source: ComponentSource }[], lod: boolean) {
    const out = new Map<string, Awaited<ReturnType<KernelClient["asmParts"]>>[number]>();
    const items = parts.map((p) => ({ ...p, name: p.source.kind === "file" ? p.source.fileName.replace(/\.[^.]+$/, "") : p.source.doc.name, bytes: sizeOf(p.source) }));
    await run("asmParts", items, async (k, p) => {
      for (const r of await k.asmParts([{ key: p.key, source: p.source }], 0, 1, lod, true)) out.set(r.key, r);
    });
    await kernel.asmKnow(parts);
    return parts.map((p) => out.get(p.key)).filter((r): r is NonNullable<typeof r> => !!r);
  }

  /** modelované díly (3470b995): hotové z minulého běhu, zbytek po jednom a podle potřeby ve více jádrech */
  const ownParts = (parts: { key: string; source: ComponentSource }[], offset: number | undefined, total: number | undefined, lod: boolean | undefined, drop: boolean | undefined) =>
    buildParts(
      {
        kernel,
        store: h.parts,
        helpers: (n) => h.builders?.(n) ?? 0,
        spread: (l, onPart, from, all) => {
          const items = l.map((p) => ({ ...p, name: sourceName(p.source), bytes: JSON.stringify(p.source).length }));
          return run("asmParts", items, async (k, p) => {
            const t = Date.now();
            for (const r of await k.asmParts([{ key: p.key, source: p.source }], 0, 1, lod === true, true)) await onPart(r, Date.now() - t);
          }, false, { from, all, count: h.builders?.(l.length) });
        },
      },
      parts, offset, total, lod, drop,
    );

  return {
    ...kernel,
    asmParts: async (parts, offset, total, lod, drop) => {
      const res = await (h.open && parts.length > 1 && parts.reduce((s, p) => s + sizeOf(p.source), 0) >= BIG.bytes ? openParts(parts, lod === true) : h.builders && parts.length > 1 && parts.every((p) => p.source.kind === "part" && !blobRefsIn(p.source).size) ? ownParts(parts, offset, total, lod, drop) : kernel.asmParts(parts, offset, total, lod, drop));
      for (const x of res) if (x.result) learn(x.key, readyOf(x.result));
      return res;
    },
    asmKnow: (parts) => {
      for (const p of parts) learn(p.key, p.ready);
      return kernel.asmKnow(parts);
    },
    exportFile: (doc, format) => (format === "step" && isBigAsm(doc) ? exportStep(doc) : kernel.exportFile(doc, format)),
    exportStats: (doc, bytes, format, full, exactMax) => (format === "step" && isBigAsm(doc) ? verify(doc, bytes, full === true, exactMax ?? EXACT_AUTO_FACES) : kernel.exportStats(doc, bytes, format, full, exactMax)),
    validity: (doc, maxFaces) => (isBigAsm(doc) ? validity(doc, maxFaces) : kernel.validity(doc, maxFaces)),
    cancel: () => {
      if (!job) return kernel.cancel();
      job.stop = true;
      for (const k of job.pool) k.shutdown();
      if (!job.pool.size) kernel.cancel(); // díly počítá hlavní jádro
      return true;
    },
    busy: () => !!job || kernel.busy(),
    progress: () => progress ?? kernel.progress(),
    onProgress: (fn) => {
      listeners.add(fn);
      const off = kernel.onProgress((p) => !progress && fn(p));
      return () => {
        listeners.delete(fn);
        off();
      };
    },
  } as K;
}

function mul(a: readonly number[], b: readonly number[]): number[] {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
