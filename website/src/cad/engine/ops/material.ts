/** `převod tvrdost|drsnost|pórovitost …` a `materiál hledat|převod|údaje|porovnat|použít …` (vlna 28, NM28). Model mění jen `použít`. */
import { designationPatch } from "../../material-designation";
import { gradeDensity } from "../../mass-model";
import { tr } from "../../i18n";
import { convertTo, filterBy, find, library, squash, type Hit } from "../../w28material/library";
import { compareKv, compareLines, densityOf, equivalentLines, groupLabel, GROUPS, hardnessAnswer, hitLine, hitsKv, materialKv, materialLines, noData, roughnessAnswer, sinterAnswer, namesRows } from "../../w28material/text";
import { materialClass } from "../../agent-strict";
import { metaOp } from "./meta";
import { coded, sayKv, type OpHandler } from "./util";

/** přesná shoda; víc materiálů se stejným označením vrátí všechny */
const exact = (text: string): Hit[] => find(text).filter((h) => h.exact);
/** nápověda k neznámé značce: podobná označení z knihovny */
const similar = (text: string): string => {
  const near = find(text, 5).filter((h) => !h.exact);
  return near.length ? ` – ${tr("podobné: {0}", near.map((h) => (h.name === h.mat.name ? h.name : `${h.name} (${h.mat.name})`)).join(", "))}` : "";
};
/** skupina slovem: část názvu skupiny, nebo druh materiálu v programu (nerez, hliník) */
const groupsOf = (word: string): string[] => {
  const f = squash(word);
  const cls = materialClass(word);
  return GROUPS.filter((g) => squash(g).includes(f) || squash(groupLabel(g)).includes(f) || (cls !== null && library().some((m) => m.kind === "metal" && m.group === g && m.cls === cls)));
};

export const materialOp: OpHandler<"material"> = async (op, ctx) => {
  const { cmd } = op;
  const fail = (lines: string[], kv = "ok=no") => {
    sayKv(ctx, kv, ...lines.slice(1));
    coded(ctx, cmd.k === "use" ? "material.not-used" : "material.no-data", { args: [lines[0].replace(/^✗ /, "")] });
  };
  const answer = (r: { ok: boolean; lines: string[]; kv: string }) => (r.ok ? sayKv(ctx, r.kv, ...r.lines) : fail(r.lines, r.kv));
  const unknown = (text: string) => fail([`${noData(tr("materiál „{0}“ v knihovně není", text))}${similar(text)}`]);
  switch (cmd.k) {
    case "hardness": {
      const hit = cmd.mat ? exact(cmd.mat)[0]?.mat : undefined;
      return answer(hardnessAnswer(cmd.scale, cmd.v, hit, cmd.mat && !hit ? (materialClass(cmd.mat) ?? cmd.mat) : undefined));
    }
    case "roughness": return answer(roughnessAnswer(cmd.in));
    case "sinter": return answer(sinterAnswer(cmd.solid, cmd.poro));
    case "convert": {
      const all = exact(cmd.text);
      if (!all.length) return unknown(cmd.text);
      if (cmd.std) return answer(equivalentLines(cmd.text, cmd.std, convertTo(cmd.text, cmd.std)));
      return sayKv(ctx, hitsKv(all), ...all.map((h) => `${h.mat.name}: ${namesRows(h.mat).map(([a, b]) => `${a} ${b}`).join("; ")} – ${tr("nejbližší odpovídající, ne totožné")}`));
    }
    case "data": {
      const all = exact(cmd.text);
      if (!all.length) return unknown(cmd.text);
      sayKv(ctx, materialKv(all[0].mat, cmd.t), ...materialLines(all[0].mat, { t: cmd.t, state: all[0].state }), ...(all.length > 1 ? [tr("stejné označení mají i: {0}", all.slice(1).map((h) => h.mat.name).join(", "))] : []));
      return;
    }
    case "compare": {
      const found = cmd.items.map((t) => ({ t, h: exact(t)[0] }));
      const miss = found.find((x) => !x.h);
      if (miss) return unknown(miss.t);
      const mats = found.map((x) => x.h.mat);
      return sayKv(ctx, compareKv(mats), ...compareLines(mats));
    }
    case "find": {
      const groups = cmd.group ? groupsOf(cmd.group) : null;
      if (groups && !groups.length) return fail([noData(tr("skupina „{0}“ v knihovně není – jsou: {1}", cmd.group!, GROUPS.map(groupLabel).join(", ")))]);
      const hits = cmd.text ? find(cmd.text, 400) : library().map((mat): Hit => ({ mat, name: mat.name, exact: false }));
      const keep = new Set(filterBy(hits.map((h) => h.mat), cmd.f));
      const list = hits.filter((h) => keep.has(h.mat) && (!groups || groups.includes(h.mat.group)));
      if (!list.length) return fail([noData(tr("nic neodpovídá – materiál s neznámou hodnotou podmínku nesplní"))]);
      const show = list.slice(0, 20);
      return sayKv(ctx, hitsKv(list), ...show.map(hitLine), ...(list.length > show.length ? [tr("a dalších {0} – zpřesněte hledání", list.length - show.length)] : []));
    }
    case "use": {
      const h = exact(cmd.text)[0];
      if (!h) return unknown(cmd.text);
      const name = cmd.std ? h.mat.std[cmd.std]?.[0] : h.state ? cmd.text : h.name;
      if (!name) return answer(equivalentLines(cmd.text, cmd.std!, convertTo(cmd.text, cmd.std!)));
      const patch = designationPatch(name);
      const rho = densityOf(h.mat);
      // třídu hustoty určuje program; z knihovny se bere jen hustota, kterou program neumí nebo by ji určil jinak (plněné plasty)
      const own = patch.material ? gradeDensity(patch.material, name) : undefined;
      const density = rho !== undefined && (own === undefined || Math.abs(own / rho - 1) > 0.01) ? rho : undefined;
      const meta = (p: Parameters<typeof metaOp>[0]["patch"]) => metaOp({ k: "meta", patch: p, line: op.line }, ctx);
      if (patch.material) {
        await meta({ ...patch, materialName: name });
        if (density !== undefined) await meta({ density });
        return;
      }
      // značku program podle názvu nezařadí (SCM440, PEEK): druh a hustota z knihovny napřed, pak označení do razítka
      if (h.mat.cls) await meta({ material: h.mat.cls });
      if (rho !== undefined) await meta({ density: rho });
      await meta({ materialName: name });
      return;
    }
  }
};
