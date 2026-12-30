/**
 * `zakázka začít [model|výkres|sestava|překreslení] ["název"]` · `zakázka stav` · `zakázka konec` (EN job, DE auftrag) –
 * vlna 25, kap. 4a.1 a 4c.2 plánu; datový model a deník v cad/job.ts. Zakázka se zapíše do dokumentu (`CadDoc.job`):
 * přežije uložení, znovuotevření i sdílení. Výstup `zakázka začít` nese pravidla, otisk dokumentace a TEXT kapitol návodu
 * povinných pro druh úlohy (konzole, plný protokol, JSON `detail`; stručný protokol jen strojovou část).
 */
import { rulesStamp, type PolicyLang } from "../../agent-strict-policy";
import { getLang, tr } from "../../i18n";
import { activeJob, jobKindLabel, jobOf, journalOf } from "../../job";
import { docWithRunJournal } from "../../w25pravda19/save-journal";
import { jobChapters, jobStartText, newJob } from "../../job-start";
import { withGenesis } from "../../job-genesis";
import { CodedError } from "../codes";
import { kv } from "../kv";
import { runOf } from "../run-doc";
import { verdictsOf } from "../agent-state";
import { sayKv, type OpHandler } from "./util";

const lang = (): PolicyLang => (["cs", "en", "de"].includes(getLang()) ? (getLang() as PolicyLang) : "cs");

export const jobOp: OpHandler<"job"> = async (op, ctx) => {
  const r = runOf(ctx);
  const cur = activeJob(r.doc);
  const now = ctx.host.now ? ctx.host.now() : Date.now();
  if (op.cmd.op === "start") {
    if (cur) throw new CodedError("job.active", [cur.id]);
    if (ctx.host.agentJob) throw new CodedError("job.active", [ctx.host.agentJob]); // kolo 18 (OB18-05): značka zakázky ve složce agenta
    // první řádek deníku = nativní založení dokumentu, na kterém zakázka začíná (cad/job-genesis.ts – přehrání ho postaví)
    const job = withGenesis(newJob(op.cmd.kind, op.cmd.title, now), r.doc);
    r.doc = { ...r.doc, job };
    r.runJob = job;
    r.changed = true;
    const chapters = jobChapters(job.kind);
    const texts = jobStartText(job, lang());
    sayKv(ctx, kv([["job", job.id], ["kind", job.kind], ["title", job.title], ["rules", rulesStamp().split(" ")[1]], ["docs", job.docs], ["chapters", chapters.length]]), ...texts);
    return;
  }
  // doklad původu (vlna 25, kap. 4a.3): zakázka ověřit ["výstup"] ["deník"] · zakázka deník ["soubor"] – engine/provenance-op.ts
  if (op.cmd.op === "verify" || op.cmd.op === "journal") return (await import("../provenance-op")).provenanceOp(op.cmd, ctx);
  const auto = !jobOf(r.doc); // bez zakázky: deník, který si vede CLI samo (KT28-20)
  const any = auto && op.cmd.op === "status" ? journalOf(docWithRunJournal(ctx.report, r.doc, ctx.line)) : jobOf(r.doc);
  if (!any) throw new CodedError("job.none");
  if (op.cmd.op === "end") {
    if (ctx.host.agentJob) throw new CodedError("job.end-agent", [ctx.host.agentJob]); // kolo 18 (OB18-05): konec jen člověk (mcad end)
    if (!cur) throw new CodedError("job.none");
    delete r.runJob;
    r.doc = { ...r.doc, job: { ...cur, ended: new Date(now).toISOString() } };
    r.changed = true;
    sayKv(ctx, kv([["job", cur.id], ["ended", 1], ["entries", cur.journal.length + (cur.dropped ?? 0)]]), tr("✓ zakázka {0} ukončena – deník (s řádky tohoto běhu) zůstává v dokumentu", cur.id));
    return;
  }
  // stav: zakázka, deník (posledních 10 řádků) a pět verdiktů tohoto běhu do teď
  // vlna 25 kolo 14 (drw5): souhrn aktivního dílu do mezistavu – řádek zakázky a J o témž tělese (w25drw5/job-status-solid.ts)
  const fin = await (await import("../../w25drw5/job-status-solid")).withActiveDoc(ctx.report.finish(), ctx);
  const v = verdictsOf(fin, r.doc, any);
  const last = any.journal.slice(-10).map((e) => `  ${e.at.slice(0, 19).replace("T", " ")} ${e.line === null ? "L-" : `L${e.line}`} ${e.result} ${e.cmd}${e.codes?.length ? ` [${e.codes.join(",")}]` : ""}`);
  sayKv(
    ctx,
    kv([["job", auto ? "none" : any.id], ...(auto ? ([["journal", any.id]] as [string, string][]) : []), ["kind", any.kind], ["ended", any.ended ? 1 : 0], ["entries", any.journal.length + (any.dropped ?? 0)], ["cmd", v.command], ["solid", v.solid], ["origin", v.origin], ["export", v.export], ["link", v.link], ["rev", v.lastValidRev ?? "-"]]),
    ...(auto ? [tr("deník {0} si vede MCAD sám od {1}: zakázka ani zadání zadané nejsou – zůstávají k potvrzení; založí je: zakázka začít", any.id, any.started.slice(0, 16).replace("T", " "))] : [tr("zakázka {0} ({1}{2}) – začata {3}{4}", any.id, jobKindLabel(any.kind), any.title ? `, „${any.title}“` : "", any.started.slice(0, 16).replace("T", " "), any.ended ? tr(", ukončena {0}", any.ended.slice(0, 16).replace("T", " ")) : "")]),
    tr("verdikty: příkaz {0} · těleso {1} · původ {2} · export {3} · odkaz {4} · poslední platná revize {5}", v.command, v.solid, v.origin, v.export, v.link, v.lastValidRev ?? "-"),
    ...((v.physics ?? "none") !== "none" || (v.dims ?? "none") !== "none" ? [tr("verdikty: fyzika pohybu {0} · kóty {1}", v.physics ?? "none", v.dims ?? "none")] : []), // KT28-13
    tr("deník: {0} příkazů (posledních 10):", any.journal.length + (any.dropped ?? 0)),
    ...last,
  );
};
