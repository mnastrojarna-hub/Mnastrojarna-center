/**
 * `zakázka začít [model|výkres|sestava|překreslení] ["název"]` · `zakázka stav` · `zakázka konec` (EN job, DE auftrag) –
 * vlna 25, kap. 4a.1 a 4c.2 plánu; datový model a deník v cad/job.ts. Zakázka se zapíše do dokumentu (`CadDoc.job`):
 * přežije uložení, znovuotevření i sdílení. Výstup `zakázka začít` nese pravidla, otisk dokumentace a TEXT kapitol návodu
 * povinných pro druh úlohy (konzole, plný protokol, JSON `detail`; stručný protokol jen strojovou část).
 */
import { AGENT_RULES_SHORT, AGENT_RULES_URL, rulesStamp, type PolicyLang } from "../../agent-strict-policy";
import { getLang, tr } from "../../i18n";
import { activeJob, jobChapters, jobKindLabel, jobOf, newJob } from "../../job";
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
    const job = newJob(op.cmd.kind, op.cmd.title, now);
    r.doc = { ...r.doc, job };
    r.changed = true;
    const chapters = jobChapters(job.kind);
    const l = lang();
    const texts = [
      tr("✓ zakázka {0} začata – druh {1}{2}", job.id, jobKindLabel(job.kind), job.title ? tr(", název „{0}“", job.title) : ""),
      tr("Pravidla (závazná, {0}):", rulesStamp()),
      AGENT_RULES_SHORT[l],
      tr("Úplná pravidla: {0}", AGENT_RULES_URL[l]),
      tr("Otisk dokumentace: {0} · kapitoly povinné pro druh úlohy (přečti je celé – text následuje):", job.docs),
      ...chapters.map((c, i) => `  ${i + 1}. ${c.title}`),
      "",
      ...chapters.map((c) => c.text),
      "",
      tr("Každá odpověď končí hlavičkou J (zakázka, ověřeno, otevřené body, chybějící kóty, pět verdiktů) a P (pravidlo pro další krok); chyba nese radu „?“ s kapitolou."),
    ];
    sayKv(ctx, kv([["job", job.id], ["kind", job.kind], ["title", job.title], ["rules", rulesStamp().split(" ")[1]], ["docs", job.docs], ["chapters", chapters.length]]), ...texts);
    return;
  }
  const any = jobOf(r.doc);
  if (!any) throw new CodedError("job.none");
  if (op.cmd.op === "end") {
    if (!cur) throw new CodedError("job.none");
    r.doc = { ...r.doc, job: { ...cur, ended: new Date(now).toISOString() } };
    r.changed = true;
    sayKv(ctx, kv([["job", cur.id], ["ended", 1], ["entries", cur.journal.length + (cur.dropped ?? 0)]]), tr("✓ zakázka {0} ukončena – deník (s řádky tohoto běhu) zůstává v dokumentu", cur.id));
    return;
  }
  // stav: zakázka, deník (posledních 10 řádků) a pět verdiktů tohoto běhu do teď
  const fin = ctx.report.finish();
  const v = verdictsOf(fin, r.doc, any);
  const last = any.journal.slice(-10).map((e) => `  ${e.at.slice(0, 19).replace("T", " ")} ${e.line === null ? "L-" : `L${e.line}`} ${e.result} ${e.cmd}${e.codes?.length ? ` [${e.codes.join(",")}]` : ""}`);
  sayKv(
    ctx,
    kv([["job", any.id], ["kind", any.kind], ["ended", any.ended ? 1 : 0], ["entries", any.journal.length + (any.dropped ?? 0)], ["cmd", v.command], ["solid", v.solid], ["origin", v.origin], ["export", v.export], ["link", v.link], ["rev", v.lastValidRev ?? "-"]]),
    tr("zakázka {0} ({1}{2}) – začata {3}{4}", any.id, jobKindLabel(any.kind), any.title ? `, „${any.title}“` : "", any.started.slice(0, 16).replace("T", " "), any.ended ? tr(", ukončena {0}", any.ended.slice(0, 16).replace("T", " ")) : ""),
    tr("verdikty: příkaz {0} · těleso {1} · původ {2} · export {3} · odkaz {4} · poslední platná revize {5}", v.command, v.solid, v.origin, v.export, v.link, v.lastValidRev ?? "-"),
    tr("deník: {0} příkazů (posledních 10):", any.journal.length + (any.dropped ?? 0)),
    ...last,
  );
};
