/** UI26-07: seskupení podobných tlačítek – nic se neztratí, lišta je nejvýš poloviční, pamatuje se naposledy použitá varianta. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { RGroup, RItem, RMenuEntry } from "@/components/cad/ribbon";
import { sketchRibbon } from "@/components/cad/sketcher";
import { visibleExt } from "../ext/index";
import { CS_TIPS, TIP_PACKAGES, loadDraftTips, loadTipPackage } from "../help/tips/index";
import { resolveTip } from "../help/tips";
import { FAMILIES, collapseGroups, countButtons, lastVariants, rememberVariant } from "./variants";

const it0 = (id: string, o: Partial<RItem> = {}): RItem => ({ id, label: id, icon: "cube", ...o });
const flat = (e: RMenuEntry[]) => e.filter((x): x is RItem => !("divider" in x));
/** všechna dosažitelná id: na liště, v nabídce, ve skupině */
const reach = (g: RGroup[]) => new Set(g.flatMap((x) => x.items.flatMap((i) => [i.id, ...flat(i.menu ?? []).map((e) => e.id), ...flat(i.split?.entries ?? []).map((e) => e.id)])));

describe("seskupení variant", () => {
  const groups: RGroup[] = [
    { label: "Tvar", big: 1, items: [it0("extrude"), it0("extrudeCut"), it0("sweep"), it0("loft"), it0("jine")] },
    { label: "Úpravy", big: 1, items: [it0("fillet"), it0("chamfer"), it0("shell"), it0("rib", { disabled: true, why: "proto" })] },
  ];
  it("skupina stojí na místě prvního člena a nic se neztratí", () => {
    const c = collapseGroups(groups, "create", {});
    expect(c.map((g) => g.items.map((i) => i.id))).toEqual([["extrude", "sweep", "jine"], ["fillet", "shell"]]);
    expect([...reach(groups)].filter((id) => !reach(c).has(id))).toEqual([]);
    expect(c[1].items[1].split?.entries.map((e) => ("divider" in e ? "—" : e.why ?? e.id))).toEqual(["shell", "proto"]);
  });
  it("tlačítko ukazuje naposledy použitou variantu, právě aktivní má přednost", () => {
    expect(collapseGroups(groups, "create", { "create/round": "chamfer" })[1].items[0]).toMatchObject({ id: "chamfer", split: { key: "create/round", current: "chamfer" } });
    const act = [{ ...groups[1], items: groups[1].items.map((i) => ({ ...i, active: i.id === "fillet" })) }];
    expect(collapseGroups(act, "create", { "create/round": "chamfer" })[0].items[0].id).toBe("fillet");
    rememberVariant("create/round", "chamfer");
    expect(lastVariants()["create/round"]).toBe("chamfer");
    expect(collapseGroups(groups, "create", { "create/round": "zmizelá" })[1].items[0].id).toBe("fillet");
  });
  it("nabídka člena se rozloží na varianty s vlastním klíčem a kontextem návodu", () => {
    const g: RGroup[] = [{ label: "Vazby", items: [it0("m1"), it0("mAdv", { disabled: true, why: "vyberte", menu: [it0("tangent"), it0("angle")] })] }];
    const e = collapseGroups(g, "asm", {})[0].items[0].split!.entries;
    expect(e.map((x) => ("divider" in x ? `— ${x.label}` : x.vkey))).toEqual(["m1", "— mAdv", "mAdv/tangent", "mAdv/angle"]);
    expect(e[2]).toMatchObject({ tipCtx: "menu:mAdv", disabled: true, why: "vyberte" });
  });
  it("vzorník šraf: na liště krátký popisek „Šrafa ANSI31“, v nabídce celý název vzoru", () => {
    const g = [{ label: "Šrafy", items: [{ id: "an-hatch", label: "Šrafa", icon: "sketch", menu: [{ id: "an-h-ANSI31", label: "ANSI31 – ANSI Iron, Brick", icon: "sketch" }, { id: "solid", label: "Plná výplň (SOLID)", icon: "sketch" }] }] }] as unknown as Parameters<typeof collapseGroups>[0];
    const b = collapseGroups(g, "draft:annotate", {})[0].items[0];
    expect(b.label).toBe("Šrafa ANSI31");
    expect(b.split!.entries.map((e) => ("divider" in e ? "" : e.label))).toEqual(["ANSI31 – ANSI Iron, Brick", "Plná výplň (SOLID)"]);
  });
  it("skica: na liště nejvýš polovina tlačítek, vše dosažitelné, každá varianta má návod", () => {
    const noop = () => undefined;
    const full = sketchRibbon({ tool: "select", setTool: noop, snapGrid: false, setSnapGrid: noop, onExportDxf: noop, onImportDxf: noop, snaps: {} as never, setSnap: noop });
    const c = collapseGroups(full, "sketch", {});
    expect(countButtons(c) / countButtons(full)).toBeLessThanOrEqual(0.5);
    expect([...reach(full)].filter((id) => !reach(c).has(id))).toEqual([]);
  });
  it("každé rozšíření z karet Plochy, Plech a Svařence je v tabulce dosažitelné a lišta je poloviční", () => {
    for (const tab of ["surface", "sheet", "weld"]) {
      const ids = visibleExt().filter((d) => d.tab === tab).map((d) => d.ext);
      const c = collapseGroups([{ label: tab, items: ids.map((id) => it0(id)) }], tab, {});
      expect(ids.filter((id) => !reach(c).has(id)), tab).toEqual([]);
      expect(countButtons(c) / ids.length, tab).toBeLessThanOrEqual(0.5);
    }
  });
  it("členové skupin existují a mají návod v cs, en i de (žádný překlep v tabulce)", async () => {
    const src = ["cad-app.tsx", "sketcher.tsx", "shape-presets.tsx", "asm-weld-dialog.tsx", "asm-weld-open.tsx", "springs/spring-between.tsx"].map((f) => fs.readFileSync(path.resolve(__dirname, "../../components/cad", f), "utf8")).join("\n");
    const ext = new Set(visibleExt().map((d) => d.ext));
    const bad: string[] = [];
    for (const l of ["cs", "en", "de"] as const) {
      const map = Object.assign({}, ...(l === "cs" ? TIP_PACKAGES.map((p) => CS_TIPS[p]) : await Promise.all(TIP_PACKAGES.map((p) => loadTipPackage(l, p)))));
      const draft = await loadDraftTips(l);
      for (const [ctx, fams] of Object.entries(FAMILIES))
        for (const f of fams)
          for (const id of f.ids) {
            if (ctx.startsWith("draft:") ? !draft[`draft/${id}`] : !resolveTip(map, id, ctx)) bad.push(`${l} ${ctx}/${f.id}: ${id} bez návodu`);
            if (l === "cs" && !ctx.startsWith("draft:") && ctx !== "sketch" && !ext.has(id) && !src.includes(`"${id}"`)) bad.push(`${ctx}/${f.id}: ${id} neexistuje`);
          }
    }
    expect(bad).toEqual([]);
  });
});
