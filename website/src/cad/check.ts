/**
 * Kontrola výsledku geometrické operace: platnost (BRepCheck), počet solidů / skořepin a „podpis“ tělesa
 * (objem, počet ploch a hran) pro zjištění, že operace těleso vůbec nezměnila.
 *
 * Proč: jádro (OCCT) umí vrátit těleso bez chyby i tehdy, když booleovská operace selhala (vrátí původní tvar),
 * nebo vrátí neplatnou geometrii (sebeprotínající plochy), se kterou pak selže export STEP. Stav „✓“ u prvku
 * musí znamenat, že výsledek je platné objemové těleso a že se operace skutečně projevila.
 */
import { tr } from "./i18n";
import * as r from "replicad";
import { splineMass } from "./w28motor/spline-mass";
import { quickVolume } from "./w28rychlost/quick-volume";
import { exactSpan, validByFaces } from "./w26pohyb/exact-progress";
import { noteBug } from "./w28hlaseni/quiet";

export type Shape = r.Shape3D;
type OC = {
  BRepCheck_Analyzer: new (s: unknown, geom: boolean, parallel?: boolean, exact?: boolean) => { IsValid(s?: unknown): boolean; delete(): void };
  TopExp_Explorer: new () => { Init(s: unknown, kind: unknown, avoid: unknown): void; More(): boolean; Next(): void; Current(): unknown; delete(): void };
  TopAbs_ShapeEnum: Record<string, unknown>;
  ShapeFix_Solid: new (s: unknown) => { Perform(p: unknown): boolean; Solid(): unknown; delete(): void };
  Message_ProgressRange: new () => unknown;
};
const oc = () => r.getOC() as unknown as OC;

export type ShapeCheck = {
  /** BRepCheck_Analyzer (topologie i geometrie) */
  valid: boolean;
  solids: number;
  shells: number;
  faces: number;
};

/** Počet podtvarů daného druhu. */
export function countSub(shape: r.AnyShape, kind: "SOLID" | "SHELL" | "FACE" | "EDGE"): number {
  const o = oc();
  const ex = new o.TopExp_Explorer();
  let n = 0;
  try {
    ex.Init(shape.wrapped, o.TopAbs_ShapeEnum[`TopAbs_${kind}`], o.TopAbs_ShapeEnum.TopAbs_SHAPE);
    while (ex.More()) {
      n++;
      ex.Next();
    }
  } finally {
    ex.delete();
  }
  return n;
}

/**
 * Složení tvaru pro očekávaný typ výsledku prvku (feature-levels.ts): objemová tělesa, plochy mimo ně (volné plochy,
 * pláště – průzkum s vynecháním těles) a všechny plochy. Levné i u velkých těles (jen průchod topologií).
 */
export function compositionOf(shape: r.AnyShape): { solids: number; free: number; faces: number } {
  const o = oc();
  const ex = new o.TopExp_Explorer();
  let free = 0;
  try {
    ex.Init(shape.wrapped, o.TopAbs_ShapeEnum.TopAbs_FACE, o.TopAbs_ShapeEnum.TopAbs_SOLID);
    while (ex.More()) {
      free++;
      ex.Next();
    }
  } finally {
    ex.delete();
  }
  return { solids: countSub(shape, "SOLID"), free, faces: countSub(shape, "FACE") };
}

/**
 * Složení tvaru pro objemový export (vlna 22, bod 22c): objemová tělesa, skořepiny (uzavřené), skořepiny mimo tělesa
 * (volné – i uzavřená skořepina bez „Uzavřít do tělesa“ je volná) a plochy mimo skořepiny. Jen průchod topologií (levné).
 */
export type SolidComposition = { solids: number; shells: number; closedShells: number; freeShells: number; closedFree: number; freeFaces: number; faces: number };

export function solidComposition(shape: r.AnyShape): SolidComposition {
  const o = oc() as OC & { BRep_Tool: { IsClosed(s: unknown): boolean } };
  const E = o.TopAbs_ShapeEnum;
  const walk = (kind: unknown, avoid: unknown, each?: (s: unknown) => void) => {
    const ex = new o.TopExp_Explorer();
    let n = 0;
    try {
      ex.Init(shape.wrapped, kind, avoid);
      for (; ex.More(); ex.Next()) {
        n++;
        each?.(ex.Current());
      }
    } finally {
      ex.delete();
    }
    return n;
  };
  const closed = (s: unknown) => {
    try {
      return o.BRep_Tool.IsClosed(s);
    } catch (bug0) {
      noteBug(bug0, "check.closed");
      return false; // bez informace o uzavřenosti
    }
  };
  let closedShells = 0;
  let closedFree = 0;
  const shells = walk(E.TopAbs_SHELL, E.TopAbs_SHAPE, (s) => void (closed(s) && closedShells++));
  const freeShells = walk(E.TopAbs_SHELL, E.TopAbs_SOLID, (s) => void (closed(s) && closedFree++));
  return {
    solids: walk(E.TopAbs_SOLID, E.TopAbs_SHAPE),
    shells,
    closedShells,
    freeShells,
    closedFree,
    freeFaces: walk(E.TopAbs_FACE, E.TopAbs_SHELL),
    faces: walk(E.TopAbs_FACE, E.TopAbs_SHAPE),
  };
}

/** změřené tvary (`solidsVolume`) */
const volumes = new WeakMap<object, number>();
/**
 * Objem jen objemových těles tvaru (součet přes solidy) – skořepiny a plochy objem nemají (22c: „pseudoobjem“ otevřené
 * plochy nebo uzavřené skořepiny bez tělesa se do objemu a hmotnosti nepočítá). 0 solidů → 0.
 * Stejné těleso na více místech sestavy se měří jednou a tvar se po vzniku nemění, takže opakovaný dotaz výsledek jen vrátí
 * (kroky zápisu STEP měřily tutéž podsestavu s 46 lopatkami až osmkrát – VE28-13).
 */
export function solidsVolume(shape: r.AnyShape): number {
  const known = volumes.get(shape);
  if (known !== undefined) return known;
  const o = r.getOC() as unknown as OC & { GProp_GProps: new () => { Mass(): number; delete(): void }; BRepGProp: { VolumeProperties(s: unknown, p: unknown, onlyClosed: boolean, skipShared: boolean, useTriangulation: boolean): void } };
  const ex = new o.TopExp_Explorer();
  const seen: { solid: { IsPartner(s: unknown): boolean; delete(): void }; v: number }[] = [];
  let v = 0;
  try {
    ex.Init(shape.wrapped, o.TopAbs_ShapeEnum.TopAbs_SOLID, o.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const solid = ex.Current() as (typeof seen)[number]["solid"];
      const same = seen.find((s) => s.solid.IsPartner(solid));
      if (same) {
        solid.delete();
        v += same.v;
        continue;
      }
      const gp = new o.GProp_GProps();
      try {
        const fine = splineMass({ wrapped: solid });
        if (!fine) o.BRepGProp.VolumeProperties(solid, gp, false, false, false);
        seen.push({ solid, v: Math.abs(fine ? fine.volume : gp.Mass()) });
        v += seen[seen.length - 1].v;
      } finally {
        gp.delete();
      }
    }
  } finally {
    ex.delete();
    seen.forEach((s) => s.solid.delete());
  }
  volumes.set(shape, v);
  return v;
}

/**
 * Platnost tvaru podle BRepCheck_Analyzer (včetně geometrických kontrol: sebeprotínající dráty, neorientovatelné plochy).
 * `exact` = přesná metoda (vlna 22, bod 22a): odchylka křivky hrany od plochy se počítá přesně (BRepLib_CheckCurveOnSurface),
 * ne v konečném počtu bodů – pomalejší, ale bez ní „platná“ znamená jen „platná rychlou kontrolou“.
 */
export function isValidShape(shape: r.AnyShape, exact = false): boolean {
  const o = oc();
  let a: { IsValid(): boolean; delete(): void } | null = null;
  try {
    a = exact ? new o.BRepCheck_Analyzer(shape.wrapped, true, false, true) : new o.BRepCheck_Analyzer(shape.wrapped, true);
    return a.IsValid();
  } catch (bug0) {
    noteBug(bug0, "check.isValidShape");
    return false;
  } finally {
    a?.delete();
  }
}

/**
 * výsledek přesné kontroly: platnost, počet ploch a ploch s vadou (hrana mimo plochu v toleranci, drát, orientace…); u neplatného
 * tělesa i čísla vadných ploch a hran (1 = F1 / E1, číslování jako výběr v aplikaci – nejvýš `IDS_MAX` z každého druhu)
 */
export type ExactCheck = { valid: boolean; faces: number; badFaces: number; ms: number; badFaceIds?: number[]; badEdgeIds?: number[] };
const IDS_MAX = 30;

/** čísla (od 1, pořadí `shape.faces` / `shape.edges`) podtvarů, které analyzátor `a` označí jako vadné */
function badIds(a: { IsValid(s?: unknown): boolean }, subs: { wrapped: unknown }[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < subs.length && out.length < IDS_MAX; i++) {
    try {
      if (!a.IsValid(subs[i].wrapped)) out.push(i + 1);
    } catch {
      out.push(i + 1);
    }
  }
  return out;
}

/**
 * Přesná kontrola platnosti (BRepCheck přesnou metodou) s počtem vadných ploch. Vadná plocha = plocha, která sama nebo
 * v kontextu svých hran / drátů / vrcholů neprojde (typicky křivka hrany dál od plochy, než dovoluje tolerance hrany).
 */
export function exactCheck(shape: r.AnyShape): ExactCheck {
  const o = oc();
  const t0 = Date.now();
  let a: { IsValid(s?: unknown): boolean; delete(): void } | null = null;
  let faces = 0;
  let badFaces = 0;
  try {
    const count = countSub(shape, "FACE");
    // vlna 26 N20-08: velké těleso po plochách s průběhem (stejný verdikt); vada = kontrola celku níže
    if (validByFaces(shape, count)) return { valid: true, faces: count, badFaces: 0, ms: Date.now() - t0 };
    a = new o.BRepCheck_Analyzer(shape.wrapped, true, false, true);
    const valid = a.IsValid();
    const ex = new o.TopExp_Explorer();
    try {
      ex.Init(shape.wrapped, o.TopAbs_ShapeEnum.TopAbs_FACE, o.TopAbs_ShapeEnum.TopAbs_SHAPE);
      while (ex.More()) {
        faces++;
        if (!valid && !a.IsValid(ex.Current())) badFaces++;
        ex.Next();
      }
    } finally {
      ex.delete();
    }
    if (valid) return { valid, faces, badFaces: 0, ms: Date.now() - t0 };
    // Q-B06 / A2: čísla vadných ploch a hran do protokolu (číslování jako v aplikaci)
    let ids: { badFaceIds?: number[]; badEdgeIds?: number[] } = {};
    try {
      const sh = shape as unknown as { faces: { wrapped: unknown }[]; edges: { wrapped: unknown }[] };
      ids = { badFaceIds: badIds(a, sh.faces), badEdgeIds: badIds(a, sh.edges) };
    } catch (bug0) {
      noteBug(bug0, "check.exactCheck");
      /* bez čísel – počet stačí */
    }
    return { valid, faces, badFaces: Math.max(1, badFaces), ms: Date.now() - t0, ...ids };
  } catch {
    return { valid: false, faces, badFaces: Math.max(1, badFaces), ms: Date.now() - t0 };
  } finally {
    a?.delete();
  }
}

/** přesná kontrola po tělesech (Q-B06): výsledek celku, kolik těles proběhlo a kolik se přeskočilo (nad limit ploch na těleso) */
/** týž tvar bez umístění v sestavě (sdílí geometrii i pořadí ploch a hran); bez umístění vrátí vstup */
function atHome(s: r.AnyShape): r.AnyShape {
  try {
    const w = s.wrapped as unknown as { Location(): { IsIdentity(): boolean; delete(): void }; Located(l: unknown, raise?: boolean): unknown };
    const at = w.Location();
    const none = at.IsIdentity();
    at.delete();
    if (none) return s;
    const o = oc() as unknown as { TopLoc_Location: new () => { delete(): void } };
    const id = new o.TopLoc_Location();
    try {
      return r.cast(w.Located(id, false) as never);
    } finally {
      id.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "check.atHome");
    return s;
  }
}

export type ExactBySolid = Omit<ExactCheck, "valid"> & { valid: boolean | null; checked: number; skipped: number; skippedFaces: number };

/**
 * Přesná kontrola velkého tvaru po tělesech (Q-B06): každé těleso (komponenta sestavy, těleso souboru) zvlášť do `perSolid`
 * ploch; větší těleso se přeskočí a počítá ve `skipped`. `valid` = false, když je vadné kterékoli zkontrolované těleso; jinak true
 * jen když se nic nepřeskočilo; přeskočené těleso bez nalezené vady = null („přesně neověřeno“, nikdy ✓).
 * Čísla vadných ploch a hran jsou v číslování celého tvaru.
 */
export function exactCheckBySolid(shape: r.AnyShape, perSolid: number): ExactBySolid {
  const t0 = Date.now();
  type Subshape = { wrapped: unknown; delete(): void };
  type IndexedShape = { faces: Subshape[]; edges: Subshape[] };
  const sh = shape as unknown as IndexedShape;
  const list: r.AnyShape[] = (shape as unknown as { solids?: r.AnyShape[] }).solids ?? [];
  let faces = 0;
  let badFaces = 0;
  let checked = 0;
  let skipped = 0;
  let skippedFaces = 0;
  let anyBad = false;
  const good: unknown[] = [];
  const badF: Subshape[] = [];
  const badE: Subshape[] = [];
  const keepBad = (subs: Subshape[], ids: number[], bad: Subshape[]) => {
    subs.forEach((s, i) => ids.includes(i + 1) ? bad.push(s) : s.delete());
  };
  const globalIds = (subs: Subshape[], bad: Subshape[]) => {
    try {
      const out: number[] = [];
      for (let i = 0; i < subs.length && out.length < IDS_MAX && bad.length; i++) {
        const w = subs[i].wrapped as { IsSame(x: unknown): boolean };
        if (bad.some((b) => w.IsSame(b.wrapped))) out.push(i + 1);
      }
      return out;
    } finally {
      subs.forEach((s) => s.delete());
    }
  };
  const all = countSub(shape, "FACE");
  try {
    for (const s of list) {
      const n = countSub(s, "FACE");
      exactSpan(faces, all);
      faces += n;
      if (n > perSolid) {
        skipped++;
        skippedFaces += n;
        continue;
      }
      checked++;
      // vlna 27 (MG27-02): opakovaný díl (tatáž geometrie, jen jiná poloha – výskyty v sestavě i v souboru STEP) stačí ověřit jednou
      const w = s.wrapped as unknown as { IsPartner(x: unknown): boolean };
      if (good.some((g) => w.IsPartner(g))) continue;
      // MT28-19: díl se ověřuje ve své vlastní poloze – metry od počátku zaokrouhlení souřadnic přidalo platnému rámu dvě „vadné“ plochy
      const own = atHome(s);
      const x = exactCheck(own);
      if (own !== s) own.delete();
      if (x.valid) {
        good.push(s.wrapped);
        continue;
      }
      anyBad = true;
      badFaces += x.badFaces;
      const ss = s as unknown as IndexedShape;
      if (x.badFaceIds?.length) keepBad(ss.faces, x.badFaceIds, badF);
      if (x.badEdgeIds?.length) keepBad(ss.edges, x.badEdgeIds, badE);
    }
    let ids: { badFaceIds?: number[]; badEdgeIds?: number[] } = {};
    try {
      if (anyBad) ids = { badFaceIds: globalIds(sh.faces, badF), badEdgeIds: globalIds(sh.edges, badE) };
    } catch (bug0) {
      noteBug(bug0, "check.exactCheckBySolid");
      /* bez čísel */
    }
    return { valid: anyBad ? false : skipped ? null : true, faces, badFaces, ms: Date.now() - t0, checked, skipped, skippedFaces, ...ids };
  } finally {
    badF.forEach((s) => s.delete());
    badE.forEach((s) => s.delete());
    list.forEach((s) => s.delete());
  }
}

/** `known` = platnost už zjistila kontrola téhož tělesa (fastbool.ts `knownSound`), zbývá spočítat, z čeho je */
export function checkShape(shape: r.AnyShape, known = false): ShapeCheck {
  return { valid: known || isValidShape(shape), solids: countSub(shape, "SOLID"), shells: countSub(shape, "SHELL"), faces: countSub(shape, "FACE") };
}

/** Pokus o opravu neplatného tělesa (ShapeFix_Solid na každém solidu). Vrátí opravené těleso jen pokud je platné. */
export function tryFixShape(shape: Shape): Shape | null {
  const o = oc();
  try {
    const solids = shape.solids;
    if (!solids.length) return null;
    const fixed: r.AnyShape[] = [];
    for (const s of solids) {
      const fix = new o.ShapeFix_Solid(s.wrapped);
      try {
        fix.Perform(new o.Message_ProgressRange());
        fixed.push(r.cast(fix.Solid() as never));
      } finally {
        fix.delete();
      }
    }
    const out = fixed.length === 1 ? fixed[0] : r.makeCompound(fixed);
    if (!r.isShape3D(out) || !isValidShape(out)) return null;
    return out;
  } catch (bug0) {
    noteBug(bug0, "check.tryFixShape");
    return null;
  }
}

export type ShapeSignature = { volume: number; faces: number; edges: number; /** počet těles (QA2-03: plocha → těleso se stejným objemem i plochami je změna) */ solids?: number };

/** Podpis tělesa – objem a počty ploch / hran (levné; stačí k rozpoznání, že se operace neprojevila). */
export function signatureOf(shape: Shape | null): ShapeSignature | null {
  if (!shape) return null;
  let volume = 0;
  try {
    volume = quickVolume(shape); // jen srovnání před / po operaci – musí být rychlé
  } catch {
    volume = NaN;
  }
  return { volume, faces: countSub(shape, "FACE"), edges: countSub(shape, "EDGE"), solids: countSub(shape, "SOLID") };
}

/** Stejné těleso (objem i topologie beze změny). */
export function sameSignature(a: ShapeSignature | null, b: ShapeSignature | null): boolean {
  if (!a || !b) return false;
  if (a.faces !== b.faces || a.edges !== b.edges) return false;
  if (a.solids !== undefined && b.solids !== undefined && a.solids !== b.solids) return false;
  if (!Number.isFinite(a.volume) || !Number.isFinite(b.volume)) return true;
  return Math.abs(a.volume - b.volume) <= 1e-9 * Math.max(1, Math.abs(a.volume));
}

/** Lidský popis stavu geometrie pro protokol a stav dokumentu. */
export function describeCheck(c: ShapeCheck): string {
  if (!c.solids) return c.shells ? tr("žádné objemové těleso – jen {0} {1} ({2} ploch)", c.shells, c.shells === 1 ? tr("plášť") : tr("pláště"), c.faces) : tr("žádné objemové těleso");
  const base = c.solids === 1 ? tr("1 těleso") : tr("{0} těles", c.solids);
  return c.valid ? tr("platná geometrie ({0})", base) : tr("NEPLATNÁ geometrie ({0}) – sebeprotínající nebo neorientovatelné plochy; export STEP může selhat", base);
}
