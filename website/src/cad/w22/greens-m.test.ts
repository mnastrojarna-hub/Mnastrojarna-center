/**
 * Vlna 22, balík M – „žádné falešně zelené“ u pohybové studie (hlavní zásada zprávy). Pro každý text úspěchu, kterého se body
 * etapy 1 balíku M týkají, je tu případ, kdy se NESMÍ vypsat: kontrola neproběhla, proběhla pro jiný vstup (jiný dokument, změněný díl,
 * změněná studie), nebo dopadla špatně.
 *
 * | text úspěchu | kde | nesmí se vypsat, když |
 * |---|---|---|
 * | „Vazby splněny ve všech krocích“ | souhrn studie (protokol, panel, API) | výsledek pro nynější stav neplatí (`pohyb stav`), vazby v některém kroku splněné nejsou |
 * | „Kolize: žádné ve všech krocích“ | souhrn studie | kolize se nepočítaly (vypnuté, nebo je jádro nespočítalo), výsledek neplatí |
 * | „Pohyb: výsledek platí … vazby splněny“, `motion=ok` | `stav` | jiný dokument, změněný díl / poloha / studie, nespočítáno, nesplněné vazby, kolize nekontrolované (`mates-ok`), ⚠ k motorům (`warn`) |
 * | „bez průniku těles v kontrolovaných krocích“ | `stav` | kolize nekontrolovány → „kolize nekontrolovány“ |
 * | platný výsledek z `motionCached` (panel „Výsledek platí“, export, `window.mcad.motion`) | panel / API | jiný dokument, jiný otisk |
 * | ✓ motor … bez varování | `pohyb motor` | začátek ≠ aktuální hodnota, motor nedojede, záporná mezera bez kontroly kolizí |
 *
 * GUI část (panel `data-motion-state`, přepnutí záložky, dávka motorů + přehrát) je v e2e `cad-w22-m.e2e.cjs`.
 */
import { describe, expect, it } from "vitest";
import { motionCached, motionRun } from "../asm-agent-kin";
import { statusKv } from "../engine/kv";
import { motionStatusOf, motionStoreOf, type MotionSlot } from "../motion-cache";
import { motionSummary } from "../motion";
import type { CadDoc } from "../types";
import { fakeEnv, press, resizePart, runLines } from "./w22-motion-fixture";

const MATE = 'sestava vazba vzdálenost "Deska A" F1 "Rám" F2 hodnota 57.5 název "ZDVIH"';
const GREEN_MATES = "Vazby splněny ve všech krocích";
// vlna 22, bod 6 (C2): dřív „Kolize: žádné ve všech krocích“ – teď počet poloh a dál věta, JAK se kontrolovalo (diskrétně / spojitě)
const GREEN_CLASH = "Kolize: žádný průnik v 3 polohách";

describe("zelené texty pohybové studie – kdy se nesmí vypsat", () => {
  it("„Vazby splněny ve všech krocích“: po změně dílu ji `pohyb stav` nevypíše (výsledek neplatí), až `pohyb spustit` po novém výpočtu", async () => {
    const env = fakeEnv();
    const a = await runLines(press(), env, MATE, "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    expect(a.log).toContain(GREEN_MATES); // platný výsledek ji má
    const changed = resizePart(a.doc, "Rám", [100, 100, 15]);
    const st = await runLines(changed, env, "pohyb stav");
    expect(st.log.join("\n")).not.toContain(GREEN_MATES);
    expect(st.log.join("\n")).not.toMatch(/rozsah pohybu|konec \[/); // žádný starý souhrn
    expect(st.codes.map((c) => c.code)).toEqual(["motion.stale"]);
    expect(st.kv).toBe("motion steps=4 t=2 motors=1 motion.stale=1 m1=range:57.5>27.15:-"); // bez výsledkových polí (conflicts=, travel=); motory = definice
    const run = await runLines(changed, env, "pohyb spustit");
    expect(run.log).toContain(GREEN_MATES);
    expect(run.codes.map((c) => c.code)).toEqual(["motion.recomputed"]);
    expect(run.kv).toBe("motion steps=4 t=2 motors=1 conflicts=0 travel=30.35mm:1 static=1 m1=range:57.5>27.15:- level=kin groups=1:z-30.35:Deska%20A"); // kolo 7, bod 15: + jméno kořene; vlna 22, M2: úroveň na konci; M3: tuhé skupiny na konci
    // krok, export i přehrání po další změně také nejdřív přepočítají (ℹ motion.recomputed) – nikdy starý krok
    const again = resizePart(changed, "Rám", [100, 100, 20]);
    const step = await runLines(again, env, "pohyb krok 4");
    expect(step.codes.map((c) => c.code)).toEqual(["motion.recomputed"]);
    expect(step.log.join("\n")).toMatch(/Deska A \[0; 0; 47,15\]/); // 20 + 27,15 (ne 42,15 ze starého výsledku)
  });
  it("„Vazby splněny…“ se nevypíše, když vazby splněné nejsou (motor proti pevné vzdálenosti)", async () => {
    const env = fakeEnv();
    const a = await runLines(press({ holder: true }), env, MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20', 'sestava vazba vzdálenost "Deska A" F1 "Přidržovač" F2 hodnota 29.5');
    const r = await runLines(a.doc, env, "pohyb motor lineární vazba 1 57,5..40 kroky 2");
    expect(r.log.join("\n")).not.toContain(GREEN_MATES);
    expect(r.log.join("\n")).toMatch(/⚠ nesplněné vazby v \d+ krocích/);
    const slot = env.motion ?? { key: "", store: motionStoreOf(env.geo) };
    expect(motionStatusOf(slot.store, slot.key, r.doc)!.state).toBe("conflict");
    expect(motionStatusOf(slot.store, slot.key, r.doc)!.line).not.toMatch(/vazby splněny/);
  });
  it("„Kolize: žádné ve všech krocích“ jen když se kolize opravdu počítaly: vypnuté ani nespočítané (bez jádra) ji nedají", async () => {
    const env = fakeEnv(); // prostředí bez kontroly kolizí
    const a = await runLines(press(), env, MATE);
    const off = await runLines(a.doc, env, "pohyb motor lineární vazba 1 57,5..27,15 kroky 2");
    expect(off.log.join("\n")).not.toContain(GREEN_CLASH);
    const asked = await runLines(a.doc, env, "pohyb motor lineární vazba 1 57,5..27,15 kroky 2 kolize");
    expect(asked.doc.motion!.collisions).toBe(true);
    expect(asked.log.join("\n")).not.toContain(GREEN_CLASH); // zapnuté, ale nespočítané ≠ žádné
    expect(motionSummary(motionCached(asked.doc, env)!, asked.doc).join("\n")).not.toContain(GREEN_CLASH);
    const checked = { ...fakeEnv(), interference: async () => [] };
    const ok = await runLines(a.doc, checked, "pohyb motor lineární vazba 1 57,5..27,15 kroky 2 kolize");
    // fáze 2 kolo 3 (bod 6): bez sledované vůle řádek pokračuje „ · vůle nekontrolována (…)“ – zelená část zůstává GREEN_CLASH
    expect(ok.log).toContain(`${GREEN_CLASH} · vůle nekontrolována (pohyb vůle "A" "B" min 0,05 | pohyb vůle pohyblivé min 0,05)`);
    // a po změně dílu ji stav studie nevypíše
    const st = await runLines(resizePart(ok.doc, "Deska A", [50, 100, 10]), checked, "pohyb stav");
    expect(st.log.join("\n")).not.toContain(GREEN_CLASH);
  });
  it("`stav`: „výsledek platí … vazby splněny“ a `motion=ok` jen pro dokument a stav výpočtu; jinak NEPLATÍ / nespočítáno a `motion.stale=1` / `motion=-`", async () => {
    const env = fakeEnv();
    const owner = {};
    const slot = (key: string): MotionSlot => ({ key, store: motionStoreOf(owner) });
    const a = await runLines(press(), { ...env, motion: slot("A") }, MATE, "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    const kvOf = (d: CadDoc, key: string) => statusKv(d, null, { components: 2, parts: 2, motion: motionStatusOf(slot(key).store, key, d) });
    const okLine = motionStatusOf(slot("A").store, "A", a.doc)!;
    expect(okLine.line).toBe("Pohyb: výsledek platí pro tento stav sestavy – 4 kroky, vazby splněny, kolize nekontrolovány (podrobně pohyb stav)");
    // kolize se v této studii nekontrolovaly: vazby splněny, ale `motion=ok` to není (oprava po kontrole – dřív `motion=ok`)
    expect(kvOf(a.doc, "A")).toMatch(/ motion=mates-ok$/);
    expect(kvOf(a.doc, "A")).not.toMatch(/ motion=ok\b/);
    // jiný dokument se stejným obsahem (druhá záložka): nespočítáno
    expect(motionStatusOf(slot("B").store, "B", a.doc)!.line).toMatch(/^Pohyb: nespočítáno/);
    expect(kvOf(a.doc, "B")).toMatch(/ motion=-$/);
    expect(kvOf(a.doc, "B")).not.toMatch(/motion=ok/);
    // změněný díl, poloha, studie: NEPLATÍ
    for (const d of [resizePart(a.doc, "Rám", [100, 100, 12]), { ...a.doc, motion: { ...a.doc.motion!, steps: 9 } }, { ...a.doc, components: a.doc.components!.map((c, i) => (i === 1 ? { ...c, placement: { ...c.placement, position: [5, 0, 67.5] as [number, number, number] } } : c)) }]) {
      const s = motionStatusOf(slot("A").store, "A", d)!;
      expect(s.state).toBe("stale");
      expect(s.line).toMatch(/^Pohyb: výsledek NEPLATÍ – od výpočtu se změnilo: /);
      expect(s.line).not.toMatch(/vazby splněny|výsledek platí/);
      expect(kvOf(d, "A")).toMatch(/ motion=stale motion\.stale=1$/);
    }
    // sestava bez studie nemá řádek ani pole
    const noStudy = { ...a.doc, motion: undefined };
    expect(motionStatusOf(slot("A").store, "A", noStudy)).toBeUndefined();
    expect(kvOf(noStudy, "A")).not.toMatch(/motion/);
  });
  it("platný výsledek pro panel, export a API (`motionCached`) nikdy z jiného dokumentu ani z jiného stavu; `motionRun` vždy vrací výsledek nynějšího stavu", async () => {
    const env = fakeEnv();
    const owner = {};
    const envA = { ...env, motion: { key: "A", store: motionStoreOf(owner) } };
    const envB = { ...env, motion: { key: "B", store: motionStoreOf(owner) } };
    const a = await runLines(press(), envA, MATE, "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    expect(motionCached(a.doc, envA)).not.toBeNull();
    expect(motionCached(a.doc, envB)).toBeNull();
    const changed = resizePart(a.doc, "Rám", [100, 100, 15]);
    expect(motionCached(changed, envA)).toBeNull();
    const res = await motionRun(changed, envA); // window.mcad.motion() jde touto cestou
    expect(res.steps[4].place["deska-a"].position[2]).toBeCloseTo(42.15, 6);
  });
  it("✓ motor bez varování jen u zadání bez skoku, s dojezdem a s nezápornou mezerou", async () => {
    const env = fakeEnv();
    const a = await runLines(press(), env, MATE);
    for (const [cmd, code] of [
      ["pohyb motor lineární vazba 1 0..30,35 kroky 2", "motion.start-jump"],
      ["pohyb motor lineární vazba 1 57,5..-5 kroky 2", "motion.gap-negative"],
    ] as const)
      expect((await runLines(a.doc, env, cmd)).codes.map((c) => c.code), cmd).toEqual([code]);
    const short = await runLines(a.doc, env, "pohyb motor lineární vazba 1 57,5..27,15 rychlost 15,175", "pohyb čas 0,5");
    expect(short.codes.map((c) => c.code)).toContain("motion.motor-short");
    expect((await runLines(a.doc, env, "pohyb motor lineární vazba 1 57,5..27,15 kroky 2")).codes).toEqual([]);
  });
});

/**
 * Vlna 22, etapa M2 (body 2, 7, 8) – zelené texty, které se NESMÍ vypsat:
 * | text | nesmí se vypsat, když |
 * |---|---|
 * | „Vazby splněny ve všech krocích“ | poloha dílu je vazbami neurčená (volný v mezi, kinematika), motor stojí na mezi |
 * | „✓ vazba N (…): hodnota …“ | úprava vazby nejde splnit (konflikt – polohy beze změny, ⚠ mate.conflict) |
 * | „Pružiny: … ✓“ v `stav` | délka nejde ověřit proti dosedacím plochám (nezkontrolováno), uložená délka plochám neodpovídá |
 * | „Úroveň simulace: kvazistatika“ | výpočet byl kinematický (výslovně nebo automaticky bez pružiny) |
 */
describe("zelené texty etapy M2 – kdy se nesmí vypsat", () => {
  it("„Vazby splněny ve všech krocích“ ne, když vazby polohu přidržovače neurčují (volný v mezi, kinematika) – ⚠ motion.undetermined", async () => {
    const env = fakeEnv();
    const a = await runLines(press({ holder: true }), env, MATE, 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 25', "pohyb motor lineární vazba 1 57,5..40 kroky 2");
    expect(a.log.join("\n")).not.toContain(GREEN_MATES);
    expect(a.log.join("\n")).toMatch(/⚠ vazby splněny ve všech krocích, ale polohu „Přidržovač“ neurčují/);
    expect(a.codes.map((c) => c.code)).toContain("motion.undetermined");
    expect(a.kv).toMatch(/ undetermined=1 level=kin groups=\S+$/); // M3: tuhé skupiny, za nimi místo zaseknutí (ZV28)
    // s preferovanou stranou je poloha určená → „Vazby splněny“ smí
    const b = await runLines(a.doc, env, 'sestava vazba 2 preferovat max', "pohyb spustit");
    expect(b.log).toContain(GREEN_MATES);
    expect(b.codes.map((c) => c.code)).not.toContain("motion.undetermined");
  });
  it("„Vazby splněny…“ ne, když motor stojí na mezi (pevná vazba přidržovače × mez) – ⚠ motion.motor-limit, bez ujetí", async () => {
    const env = fakeEnv();
    const a = await runLines(press({ holder: true }), env, MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20', 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 40', "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    expect(a.log.join("\n")).not.toContain(GREEN_MATES);
    expect(a.codes.map((c) => c.code)).toContain("motion.motor-limit");
    expect(a.kv).toMatch(/ stopped=\d+ level=kin groups=\S+ jam=step:\d+,\S+ jam-mates=/); // M3: tuhé skupiny na konci řádku
  });
  it("„Vazby splněny…“ ne ani v DYNAMICE, když motor stojí na mezi – zastavený pohon = nesplněná vazba motoru jako v kinematice (kolo 7)", async () => {
    // dřív: dynamika vedle ⚠ motion.motor-limit (stopped=N) psala „Vazby splněny ve všech krocích“ a conflicts=0, kinematika téhož
    // dokumentu „nesplněné vazby v N krocích“ + motion.conflict ZDVIH (oponent kola 6)
    const env = fakeEnv();
    const base = [MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20', 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 40'];
    const dyn = await runLines(press({ holder: true }), env, ...base, "pohyb dynamika čas 2 krok 0.002 snímky 10", "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    expect(dyn.last.log.join("\n")).not.toContain(GREEN_MATES);
    expect(dyn.kv).toMatch(/ mode=dyn /);
    expect(dyn.kv).toMatch(/ stopped=[1-9]/);
    const n = Number(dyn.kv!.match(/ conflicts=(\d+)/)![1]);
    expect(n).toBeGreaterThan(0);
    expect(dyn.last.log.join("\n")).toMatch(/⚠ nesplněné vazby v \d+ krocích/);
  });
  it("„Vazby splněny…“ jen s polohou, která neujela: preference meze, kterou pevná vazba nedovolí splnit, neposune díly v X/Y (fáze 2)", async () => {
    // dřív: preference min|max proti pevné vazbě → penalizační optimum ujelo o ~5,6–7,9 m v X/Y s natočením kolem Z a souhrn hlásil
    // „Vazby splněny ve všech krocích“ (tvrdé vazby po úklidu splněné) – falešná zelená
    const env = fakeEnv();
    for (const prefer of ["min", "max"]) {
      // repro bodu 8: Přidržovač 60 × 60 × 8 na Z 34,5 (PEVNÁ 24,5 k rámu), Mez ⟨5; 25⟩ k Desce A, motor 57,5 → 40
      const h = press({ holder: true });
      const holder = resizePart({ ...h, components: h.components!.map((c) => (c.id === "přidržovač" ? { ...c, placement: { ...c.placement, position: [0, 0, 34.5] as [number, number, number] } } : c)) }, "Přidržovač", [60, 60, 8]);
      const a = await runLines(holder, env, MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 24.5 název "PEVNÁ"', 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 25 název "Mez"', `sestava vazba "Mez" preferovat ${prefer}`, "pohyb kinematika", "pohyb motor lineární vazba 1 57,5..40 kroky 4");
      const res = await motionRun(a.doc, env); // tentýž výsledek (mezipaměť pohybu) jako protokol výše
      for (const s of res.steps)
        for (const id of ["deska-a", "přidržovač"]) {
          const p = s.place[id];
          const p0 = holder.components!.find((c) => c.id === id)!.placement;
          expect(Math.hypot(p.position[0] - p0.position[0], p.position[1] - p0.position[1]), `${prefer} krok ${s.i} ${id} XY`).toBeLessThan(1e-6);
          expect(Math.max(...p.rotation.map(Math.abs)), `${prefer} krok ${s.i} ${id} ∠`).toBeLessThan(1e-6);
        }
      // zelená věta smí být jen s neujetou polohou: celkový posuv = jen motor (17,5 mm desky)
      expect(a.log, prefer).toContain(GREEN_MATES);
      expect(a.kv, prefer).toMatch(/ travel=17\.5mm:1 /);
    }
  });
  it("„✓ vazba … hodnota“ ne, když úpravu nejde splnit: ⚠, polohy beze změny, ⚠ mate.conflict s nejbližší dosažitelnou hodnotou", async () => {
    const env = fakeEnv();
    const a = await runLines(press({ holder: true }), env, MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20', 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 40');
    const before = a.doc.components!.map((c) => c.placement);
    const r = await runLines(a.doc, env, 'sestava vazba "ZDVIH" hodnota=30');
    expect(r.log[0]).toMatch(/^⚠ vazba 1 /);
    expect(r.log.join("\n")).not.toMatch(/^✓ vazba 1/m);
    expect(r.doc.components!.map((c) => c.placement)).toEqual(before);
    const c = r.codes.find((x) => x.code === "mate.conflict")!;
    expect(c.text).toMatch(/nejbližší dosažitelná hodnota 33 mm \(zadáno 30 mm\) – brání: /);
  });
  it("„Pružiny: … ✓“ ne, když délku nešlo ověřit proti plochám, ani když uložená délka plochám neodpovídá", async () => {
    const { springStatusLine } = await import("../asm-spring");
    const doc: CadDoc = { ...press(), components: [...press().components!, { id: "s", name: "P", source: { kind: "part", doc: (await import("../library/pins")).compressionSpring.make({ d: 2, D: 18, L: 32, n: 6 }) as CadDoc }, placement: { position: [0, 0, 10], rotation: [0, 0, 0] }, spring: { a: { compId: "rám", face: 1 }, b: { compId: "deska-a", face: 0 }, free: 32, solid: 14, length: 25, offset: 0, seat: 25 } }] };
    expect(springStatusLine(doc)).toMatch(/✓$/); // bez kontroly dosavadní tvar (jen uložená délka)
    expect(springStatusLine(doc, { checked: false, stale: [] })).not.toContain("✓");
    expect(springStatusLine(doc, { checked: true, stale: [{ id: "s", name: "P", stored: 25, derived: 57.5, seat: 57.5, offset: 0 }] })).toMatch(/– ⚠ pružina „P“: uložená délka 25 mm neodpovídá dosedacím plochám \(57,5 mm\)/);
  });
  it("„Pružiny: … ✓“ / „✓ pružina“ ne, když je dosedací plocha po změně dílu ztracená – ani s uloženou délkou, ani v pohybu (kolo 4)", async () => {
    const { springStatusLine, springMotionLines } = await import("../asm-spring");
    const { mateLines } = await import("../agent-asm");
    const spring = { a: { compId: "rám", face: 1, lost: { kind: "plane" as const, origin: [10, 20, 5] as [number, number, number], normal: [0, 0, 1] as [number, number, number], area: 800, why: "none" as const } }, b: { compId: "deska-a", face: 0 }, free: 32, solid: 14, rate: 2, length: 25, offset: 0, seat: 25 };
    const doc: CadDoc = { ...press(), components: [...press().components!, { id: "s", name: "P", source: { kind: "part", doc: (await import("../library/pins")).compressionSpring.make({ d: 2, D: 18, L: 32, n: 6 }) as CadDoc }, placement: { position: [0, 0, 10], rotation: [0, 0, 0] }, spring }] };
    for (const line of [springStatusLine(doc)!, springStatusLine(doc, { checked: false, stale: [] })!]) {
      expect(line).not.toContain("✓");
      expect(line).not.toMatch(/25 mm|F 14 N|uložená délka/);
      expect(line).toMatch(/„P“ – ztracená dosedací plocha A F2 \(„Rám“\): délka a síla nezkontrolovány – sestava pružina "P" mezi "Rám" <plocha> "Deska A" F1/);
    }
    expect(springMotionLines(doc, [{ i: 0, t: 0 }]).join("\n")).toMatch(/^⚠ pružina „P“ – ztracená dosedací plocha A F2/);
    const list = mateLines(doc, {}).join("\n");
    expect(list).toContain("· pružiny se ztracenou dosedací plochou: 1");
    expect(list).toMatch(/pružina „P“ „Rám“ F2 → „Deska A“ F1 – ztracená reference: A F2 dílu „Rám“ \(rovinná \+Z · střed \[10; 20; 5\] · 800 mm²\) po úpravě dílu neexistuje/);
  });
  it("strojové „mates=N/N“ bez značky ne, když má pružina ztracenou dosedací plochu – springs.lost=1 v = status, D a Σ (kolo 5)", async () => {
    const { docKv, sigmaLine } = await import("../engine/protocol");
    const { docSummaryOf } = await import("../engine/kv");
    const spring = { a: { compId: "rám", face: 1, lost: { kind: "plane" as const, origin: [10, 20, 5] as [number, number, number], normal: [0, 0, 1] as [number, number, number], area: 800, why: "none" as const } }, b: { compId: "deska-a", face: 0 }, free: 32, length: 25 };
    const base = press();
    const doc: CadDoc = { ...base, components: [...base.components!, { id: "s", name: "P", source: { kind: "part", doc: (await import("../library/pins")).compressionSpring.make({ d: 2, D: 18, L: 32, n: 6 }) as CadDoc }, placement: { position: [0, 0, 10], rotation: [0, 0, 0] }, spring }] };
    const okMates = Object.fromEntries((doc.mates ?? []).map((m) => [m.id, "ok" as const]));
    const lost = docSummaryOf(doc, null, { mates: okMates } as never);
    expect(lost.springs).toEqual({ total: 1, lost: 1 });
    expect(docKv(lost)).toMatch(/\bsprings\.lost=1$/);
    expect(statusKv(doc, null, { mates: okMates } as never)).toMatch(/ springs\.lost=1 /);
    expect(sigmaLine({ docs: [{ ...lost, main: true }], files: [], entries: [], ms: 0, peakMB: 0, counts: { lines: 0, ops: 0, errors: 0, warnings: 0, notes: 0 } } as never)).toMatch(/ springs\.lost=1 /);
    // tytéž dosedací plochy bez ztráty: žádná značka (dřívější řádky beze změny)
    const fine: CadDoc = { ...doc, components: doc.components!.map((c) => (c.id === "s" ? { ...c, spring: { ...spring, a: { compId: "rám", face: 1 } } } : c)) };
    expect(docSummaryOf(fine, null, { mates: okMates } as never).springs).toBeUndefined();
    expect(docKv(docSummaryOf(fine, null, { mates: okMates } as never))).not.toMatch(/springs/);
  });
  it("„✓ vazba … preferovaná strana min · ok“ ne, když preferenci přebijí jiné vazby / pružina – ⚠ „preference se neuplatnila“ (kolo 6)", async () => {
    const env = fakeEnv();
    const a = await runLines(press({ holder: true }), env, MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20 název "PEVNÁ"', 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 40 název "Mez"', 'sestava vazba "Mez" preferovat min');
    const line = a.last.log[0];
    expect(line).not.toMatch(/^✓/);
    expect(line).toMatch(/^⚠ vazba 3 .*preferovaná strana min, preference se neuplatnila \(jiné vazby; hodnota 29,5\)/);
    // preference, kterou nic nebrání: ✓
    const b = await runLines(press({ holder: true }), env, MATE, 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 40 název "Mez"', 'sestava vazba "Mez" preferovat min');
    expect(b.last.log[0]).toMatch(/^✓ vazba 2 .*preferovaná strana min · ok/);
  });
  it("otevřený dokument se ztracenou dosedací plochou (plocha, kterou díl nemá): ne čistý stav – strana ztracená, springs.lost=1 (kolo 6)", async () => {
    const { markMissingSeats } = await import("../asm-spring-agent");
    const { docKv, } = await import("../engine/protocol");
    const { docSummaryOf } = await import("../engine/kv");
    const base = press();
    const doc: CadDoc = { ...base, components: [...base.components!, { id: "s", name: "P", source: { kind: "part", doc: (await import("../library/pins")).compressionSpring.make({ d: 2, D: 18, L: 32, n: 6 }) as CadDoc }, placement: { position: [0, 0, 10], rotation: [0, 0, 0] }, spring: { a: { compId: "rám", face: 1 }, b: { compId: "deska-a", face: 99 }, free: 32, length: 25 } }] };
    expect(docKv(docSummaryOf(doc, null, { mates: {} } as never))).not.toMatch(/springs\.lost/); // dřív: čistý řádek po otevření
    const m = await markMissingSeats(doc, fakeEnv());
    expect(docKv(docSummaryOf(m.doc, null, { mates: {} } as never))).toMatch(/\bsprings\.lost=1\b/);
  });
  it("„Vazby splněny ve všech krocích“ ne, když kvazistatika začne jinde než uložená poloha (pružina posune přidržovač v kroku 0) – ⚠ motion.start-jump (kolo 6, oponent)", async () => {
    // dřív: krok 0 kvazistatiky v rovnováze pružin (přidržovač o 2,5 mm níž než v sestavě) bez ⚠ a „Vazby splněny ve všech krocích“ –
    // start0 hlídal jen díly mezí s preferencí
    const env = fakeEnv();
    const base = press({ holder: true });
    const spr = (await import("../library/pins")).compressionSpring.make({ d: 2, D: 18, L: 32, n: 6 }) as CadDoc;
    const doc: CadDoc = { ...base, components: [...base.components!, { id: "s", name: "P", source: { kind: "part", doc: spr }, placement: { position: [0, 0, 38], rotation: [0, 0, 0] } }] };
    const setup = [MATE, 'sestava vazba mez-vzdálenosti "Přidržovač" F2 "Deska A" F1 min 5 max 40 název "Mez"', 'sestava vazba mez-vzdálenosti "Přidržovač" F1 "Rám" F2 min 0 max 500 název "Dosed"', 'sestava vazba zámek "P" "Přidržovač"', 'sestava pružina "P" mezi "Přidržovač" "Deska A" volná 32 blok 14 tuhost 20'];
    const a = await runLines(doc, env, ...setup, "pohyb motor lineární vazba 1 57,5..40 kroky 2");
    const txt = a.last.log.join("\n");
    expect(txt).not.toMatch(new RegExp(`^ ?${GREEN_MATES}$`, "m"));
    expect(txt).toMatch(/⚠ vazby splněny ve všech krocích, ale krok 0 je jinde než poloha v sestavě \(„Přidržovač“/);
    const jump = a.last.codes?.find((c) => c.code === "motion.start-jump");
    expect(jump?.text).toMatch(/„Přidržovač“ 2,5 mm.*uložená poloha není v rovnováze pružin/);
    // týž model v rovnováze (mez max 25 – sestava ho sama posadí na 34,5): ⚠ krok 0 není, „Vazby splněny…“ ano
    const b = await runLines(doc, env, ...setup.map((l) => l.replace("max 40", "max 25")), "pohyb motor lineární vazba 1 57,5..40 kroky 2");
    expect((b.last.codes ?? []).some((c) => c.code === "motion.start-jump")).toBe(false);
    expect(b.last.log.join("\n")).toMatch(new RegExp(`^ ?${GREEN_MATES}$`, "m"));
  });
  it("„Úroveň simulace: kvazistatika“ ne u kinematického výpočtu", async () => {
    const env = fakeEnv();
    const a = await runLines(press(), env, MATE, "pohyb motor lineární vazba 1 57,5..40 kroky 2");
    expect(a.log.join("\n")).toMatch(/Úroveň simulace: kinematika – .*zvoleno automaticky: sestava nemá pružinu/);
    expect(a.log.join("\n")).not.toMatch(/Úroveň simulace: kvazistatika/);
    expect(a.kv).toMatch(/ level=kin groups=\S+$/); // M3: tuhé skupiny na konci řádku
  });
});

/**
 * Etapa M3 (body 3, 10, 15): fáze, motory při definici, tuhé skupiny.
 *
 * | text úspěchu | nesmí se vypsat, když |
 * |---|---|
 * | „Fáze N „X“: … nesplněné vazby 0“ | fáze nenastala (⚠ motion.phase-unreached), ve fázi jsou nesplněné vazby / motor na mezi |
 * | `phases=N/N` | některá fáze nenastala (`phases=4/5`) |
 * | „pohání: „X“ …“ (motor hýbe díly) | motorem nejde pohnout (stupeň volnosti drží vazby) → „nepohne se“ a ⚠ motion.motor-conflict |
 * | ✓ motor bez varování | druhý motor na tomtéž stupni volnosti (⚠ motion.motor-conflict), motor na téže vazbě nahrazen (ℹ motion.motor-replaced) |
 * | „na konci zpět ve výchozí poloze“ (skupina) | skupina na konci jinde než na začátku |
 */
describe("zelené texty etapy M3 – kdy se nesmí vypsat", () => {
  const mk3 = (d: CadDoc) => d;
  it("fáze, která nenastala: žádný řádek „Fáze … nesplněné vazby 0“, ale ⚠; phases=1/2", async () => {
    const env = fakeEnv();
    const a = await runLines(mk3(press()), env, MATE, 'pohyb fáze "Dolů"', 'pohyb fáze "Nikdy" při vazba "ZDVIH" <= 1', "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    const txt = a.log.join("\n");
    expect(txt).toMatch(/Fáze 1 „Dolů“: .* nesplněné vazby 0/);
    expect(txt).not.toMatch(/Fáze 2 „Nikdy“: .*nesplněné vazby 0/);
    expect(txt).toMatch(/⚠ fáze 2 „Nikdy“ nenastala/);
    expect(a.codes.map((c) => c.code)).toContain("motion.phase-unreached");
    expect(a.kv).toMatch(/ phases=1\/2$/);
  });
  it("fáze s nesplněnými vazbami / motorem na mezi: řádek fáze to řekne, ne „nesplněné vazby 0“", async () => {
    const env = fakeEnv();
    // od 1 s se zapne pevná vzdálenost desky (zachytí nynější mezeru) – motor dál žádá pohyb → stojí na mezi
    const a = await runLines(mk3(press({ holder: true })), env, MATE, 'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20 název "PEVNÁ"', 'sestava vazba vzdálenost "Deska A" F1 "Přidržovač" F2 hodnota 29.5 název "DRŽ"', 'sestava vazba "DRŽ" potlačit', 'pohyb fáze "Volně"', 'pohyb fáze "Drží" od 1 s zapnout vazba "DRŽ"', "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    const txt = a.log.join("\n");
    expect(txt).toMatch(/Fáze 1 „Volně“: .*nesplněné vazby 0/);
    expect(txt).toMatch(/Fáze 2 „Drží“: .*(nesplněné vazby v \d+ krocích|motor na mezi v \d+ krocích)/);
    expect(txt).not.toMatch(/Fáze 2 „Drží“: .*nesplněné vazby 0$/m);
    expect(txt).not.toContain(GREEN_MATES);
  });
  it("motor, kterým nejde pohnout: „nepohne se“ a ⚠ motion.motor-conflict, žádné „pohání: „…““", async () => {
    const env = fakeEnv();
    const a = await runLines(mk3(press()), env, MATE, 'sestava vazba zámek "Deska A" "Rám"', "pohyb motor lineární vazba 1 57,5..27,15 kroky 2");
    const txt = a.log.join("\n");
    expect(txt).not.toMatch(/pohání: „/);
    expect(a.codes.map((c) => c.code)).toContain("motion.motor-conflict");
  });
  it("druhý motor na tomtéž stupni volnosti: žádné „✓ motor 2“, jen „→ motor 2 přijat, ale je v konfliktu“ + ⚠ motion.motor-conflict; nahrazení motoru nikdy potichu", async () => {
    // kolo 6 (změna zamýšleného chování): dřív se tu ověřovalo jen „✓ motor 2 má vedle sebe ⚠“ – přijetí konfliktního motoru bylo
    // zelené (falešná zelená podle ověření bodu 10); teď přijetí bez ✓
    const env = fakeEnv();
    const a = await runLines(mk3(press()), env, MATE, 'sestava vazba souosost "Deska A" F3 "Rám" F3 název "OSA"', "pohyb motor lineární vazba 1 57,5..27,15 kroky 2", 'pohyb motor lineární vazba "OSA" 0..-5 kroky 2');
    expect(a.codes.map((c) => c.code)).toContain("motion.motor-conflict");
    expect(a.log.some((l) => /^✓ motor 2/.test(l))).toBe(false);
    expect(a.log.some((l) => /^→ motor 2 přijat, ale je v konfliktu/.test(l))).toBe(true);
    const b = await runLines(a.doc, env, "pohyb motor lineární vazba 1 57,5..40 kroky 2");
    expect(b.codes.map((c) => c.code)).toContain("motion.motor-replaced");
  });
  it("„✓ fáze … vazba „X“ ≤ …“ ne, když hodnotu vazby nejde měřit (zámek) – ✗ při definici; fáze na mezi vzdálenosti se měří (kolo 6)", async () => {
    const env = fakeEnv();
    const a = await runLines(mk3(press({ holder: true })), env, MATE, 'sestava vazba zámek "Přidržovač" "Deska A" název "Z"', 'sestava vazba mez-vzdálenosti "Přidržovač" F1 "Rám" F2 min 0 max 500 název "Dosed"');
    await expect(runLines(a.doc, env, 'pohyb fáze "Nikdy" při vazba "Z" <= 0')).rejects.toThrow(/nejde měřit/);
    const b = await runLines(a.doc, env, 'pohyb fáze "Dolů"', 'pohyb fáze "Dosed" při vazba "Dosed" <= 5', "pohyb motor lineární vazba 1 57,5..27,5 kroky 6");
    expect(b.log.join("\n")).not.toMatch(/nejbližší hodnota \?/);
    expect(b.kv).toMatch(/ phases=2\/2 jam=step:/);
  });
  it("tuhá skupina: „na konci zpět ve výchozí poloze“ jen když se opravdu vrátila", async () => {
    const env = fakeEnv();
    const there = await runLines(mk3(press()), env, MATE, "pohyb motor lineární vazba 1 57,5..27,15 kroky 4");
    expect(there.log.join("\n")).not.toContain("na konci zpět ve výchozí poloze");
    const back = await runLines(there.doc, env, "pohyb motor lineární vazba 1 57,5..27,15 tam a zpět kroky 8");
    expect(back.log.join("\n")).toContain(" „Deska A“: ΔZ −30,35 mm · na konci zpět ve výchozí poloze");
  });
});
