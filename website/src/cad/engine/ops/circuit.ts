/** `obvod …` (vlna 28, LT28-04) – výpočet elektrického obvodu: ustálený stav, průběh v čase, úbytek a jištění. Model nemění a nepotřebuje ho. */
import { tr } from "../../i18n";
import { pick, schemeSvg, waveSvg } from "../../w28obvody/picture";
import { solveCircuit } from "../../w28obvody/solve";
import { circuitKv, circuitLines, judge } from "../../w28obvody/text";
import { coded, sayKv, sayProof, type OpHandler } from "./util";

export const circuitOp: OpHandler<"circuit"> = async (op, ctx) => {
  const { cmd } = op;
  const r = solveCircuit(cmd.net);
  if (cmd.chart) {
    const { lost } = pick(r, cmd.chart);
    if (lost.length) r.notes.push(tr("graf: {0} v obvodu není (zadej uzel B, proud I(R1), otáčky n(M1))", lost.join(", ")));
  }
  sayKv(ctx, circuitKv(r), ...circuitLines(r, cmd.net));
  sayProof(ctx, "circuit", circuitKv(r));
  const v = judge(r);
  const why = v.text.replace(/^[^:]+: /, "");
  if (v.state === "bad") coded(ctx, "circuit.fail", { args: [why] });
  else if (v.state === "warn") coded(ctx, "circuit.warn", { args: [why] });
  const doc = ctx.run.doc;
  const save = async (label: string, name: string, svg: string) => {
    const f = await ctx.host.files.write({ name: `${doc?.name ?? "MCAD"}_${name}.svg`, mime: "image/svg+xml", data: new TextEncoder().encode(svg), doc: doc?.name ?? "", format: "svg" });
    ctx.report.ok(ctx.line, `${label}: ${f.name}`, doc?.name);
    ctx.log?.body.push({ line: ctx.line, text: `✓ ${label}: ${f.name}` });
  };
  if (cmd.chart) {
    const svg = waveSvg(r, cmd.chart);
    if (svg) await save(tr("Graf průběhů"), tr("obvod-graf"), svg);
    else ctx.log?.body.push({ line: ctx.line, text: `ℹ ${tr("stejnosměrný ustálený stav nemá průběh, graf se nekreslí (přidej čas 50 ms)")}` });
  }
  if (cmd.scheme) await save(tr("Schéma obvodu"), tr("obvod-schéma"), schemeSvg(cmd.net, { width: 1100 }));
};
