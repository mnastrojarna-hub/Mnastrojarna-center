/** Vlna 26 (N20-10): zdrojový model samostatného 2D listu – štítek „list je starší než model“, porovnání revizí a potvrzení. */
import { useState } from "react";
import { fmtDate } from "@/cad/doc-outputs";
import { tr } from "@/cad/i18n";
import { draftOutdatedText, sourceModels, sourceOf, sourceState, withSource } from "@/cad/w26vykres/draft-source";
import { purposeLabel, purposeText, type DraftPurpose } from "@/cad/w27rucne/manual-draft";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import type { DraftUiApi, DraftUiExt } from "./ui-ext";

const btn = "rounded border border-[#cfd6de] bg-white px-2 py-1.5 text-[11.5px] font-medium hover:border-brand disabled:opacity-40";

function SourcePanel({ api }: { api: DraftUiApi }) {
  const docs = api.models?.() ?? [];
  const st = sourceState(api.doc, docs);
  const list = sourceModels(docs);
  const [pick, setPick] = useState("");
  const cur = pick || list.find((d) => d.name === st.src?.name)?.name || list[0]?.name || "";
  const link = (name: string, done: string) => {
    const m = list.find((d) => d.name === name);
    if (!m) return;
    api.setDoc?.(withSource(api.doc, sourceOf(m, new Date().toISOString())));
    api.flash(done);
  };
  const row = (a: string, b: string, warn = false) => (
    <div className="flex gap-2">
      <span className="w-28 shrink-0 text-[#6b7785]">{a}</span>
      <span className={cn("min-w-0 break-words font-medium", warn && "text-[#b45309]")}>{b}</span>
    </div>
  );
  return (
    <div className="space-y-2 p-2 text-[12px]" data-draft-source={st.state}>
      <p className="text-[11px] leading-snug text-[#6b7785]">{tr("2D list se po změně modelu sám nepřekreslí. Vyberte model, podle kterého je nakreslený – když se změní, list to ohlásí.")}</p>
      {st.src && (
        <div className="space-y-1 rounded border border-[#e3e8ee] p-2">
          {row(tr("Model"), st.src.name)}
          {row(tr("List podle"), `${st.src.rev} · ${fmtDate(st.src.at)}`)}
          {row(tr("Model teď"), st.state === "closed" ? tr("není otevřený – nejde porovnat") : st.dataOnly ? tr("{0}, jiný název, číslo nebo materiál", st.now!) : st.now!, st.state === "outdated")}
          {st.state === "ok" && <p className="text-[#14532d]">{tr("List odpovídá modelu.")}</p>}
        </div>
      )}
      {st.state === "outdated" && (
        <div className="space-y-1.5 rounded border border-[#f59e0b] bg-[#fffbeb] p-2 text-[#92400e]" role="status">
          <p>{tr("List je starší než model. Zkontrolujte ho a upravte, co se změnilo; pak potvrďte.")}</p>
          <button type="button" data-draft-source-confirm className={btn} onClick={() => link(st.src!.name, tr("Potvrzeno: list odpovídá nynějšímu modelu."))}>
            {tr("List odpovídá modelu")}
          </button>
        </div>
      )}
      {list.length ? (
        <div className="flex gap-1.5">
          <select data-draft-source-pick aria-label={tr("Zdrojový model")} className="min-w-0 flex-1 rounded border border-[#cfd6de] bg-white px-1.5 py-1" value={cur} onChange={(e) => setPick(e.target.value)}>
            {list.map((d, i) => (
              <option key={i} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          <button type="button" data-draft-source-link className={btn} onClick={() => link(cur, tr("List je podle modelu „{0}“.", cur))}>
            {tr("Nastavit")}
          </button>
        </div>
      ) : (
        <p className="text-[#6b7785]">{tr("Žádný díl ani sestava nejsou otevřené v záložce.")}</p>
      )}
      {st.src && (
        <button type="button" data-draft-source-drop className={btn} onClick={() => api.setDoc?.(withSource(api.doc, null))}>
          {tr("Zrušit vazbu na model")}
        </button>
      )}
    </div>
  );
}

/** MG27-13: účel ručně kresleného listu (`2d účel`) – tiskne se na okraj listu, člověk ho tu vidí, zapíše i zruší */
function PurposePanel({ api }: { api: DraftUiApi }) {
  const now = api.doc.draft?.ext?.purpose;
  const [kind, setKind] = useState<DraftPurpose["kind"]>("sketch");
  const [why, setWhy] = useState("");
  const put = (p: DraftPurpose | null) => {
    const { purpose: _old, ...ext } = api.doc.draft!.ext ?? {};
    void _old;
    api.setDoc?.({ ...api.doc, draft: { ...api.doc.draft!, ext: p ? { ...ext, purpose: p } : ext } });
  };
  return (
    <details className="border-t border-[#e3e8ee] p-2 text-[12px]" data-draft-purpose={now?.kind ?? ""} open={!!now}>
      <summary className="cursor-pointer py-1 font-medium">{tr("List není výkres modelu")}</summary>
      {now ? (
        <div className="space-y-1.5 pt-1">
          <p className={now.kind === "building" ? "" : "text-[#92400e]"}>{purposeText(now)}</p>
          <button type="button" data-draft-purpose-drop className={btn} onClick={() => put(null)}>
            {tr("Zrušit účel listu")}
          </button>
        </div>
      ) : (
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] leading-snug text-[#6b7785]">{kind === "building" ? tr("Půdorys, řez, pohled nebo profese: názvy místností, legendy a výpisy nemají limit řádků.") : tr("Skica, schéma nebo předloha: účel a důvod se vytisknou na okraj listu, aby ho nikdo nebral jako výrobní výkres.")}</p>
          <select aria-label={tr("Účel listu")} data-draft-purpose-kind className="w-full rounded border border-[#cfd6de] bg-white px-1.5 py-1.5" value={kind} onChange={(e) => setKind(e.target.value as DraftPurpose["kind"])}>
            {(["building", "sketch", "schema", "reference", "other"] as const).map((k) => (
              <option key={k} value={k}>
                {purposeLabel(k)}
              </option>
            ))}
          </select>
          <input aria-label={kind === "building" ? tr("Co list ukazuje") : tr("Důvod")} data-draft-purpose-why className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5" placeholder={kind === "building" ? tr("co list ukazuje, např. půdorys 1. NP") : tr("proč list nevzniká z modelu")} value={why} onChange={(e) => setWhy(e.target.value)} />
          <button type="button" data-draft-purpose-set className={btn} disabled={why.trim().length < 10} onClick={() => put({ kind, why: why.trim() })}>
            {tr("Zapsat na list")}
          </button>
        </div>
      )}
    </details>
  );
}

export const sourceUi: DraftUiExt = {
  id: "source",
  ribbon: (api) => ({
    output: [{ label: tr("Model"), items: [{ id: "src-model", label: tr("Zdrojový model"), icon: "draftSource", hint: tr("podle které revize modelu je list nakreslený; po změně modelu upozorní"), onClick: () => api.openPanel("source") }] }],
  }),
  panels: { source: { title: () => tr("Zdrojový model"), icon: "draftSource", render: (api) => (
        <>
          <SourcePanel api={api} />
          <PurposePanel api={api} />
        </>
      ) } },
  statusLeft: (api) => {
    const text = api.doc.draftSource ? draftOutdatedText(sourceState(api.doc, api.models?.() ?? [])) : null;
    return text ? (
      <button key="source-old" type="button" data-draft-outdated title={text} onClick={() => api.openPanel("source")} className="flex shrink-0 items-center gap-1 rounded bg-[#f59e0b] px-1.5 py-0.5 font-semibold text-white">
        <CadIcon name="draftSource" className="h-4 w-4" />
        {tr("List je starší než model")}
      </button>
    ) : null;
  },
};
