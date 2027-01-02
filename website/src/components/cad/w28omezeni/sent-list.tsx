"use client";
/** Moje odkazy (SO28-03): odkazy odeslané z tohoto prohlížeče – změna práv příjemce a zneplatnění bez nového odkazu. */
import { useEffect, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { groupShareCode } from "@/cad/share";
import { LIVE_RIGHTS, rightsText, type Right } from "@/cad/w28omezeni/rights";
import { changeRights, onSentLinks, revokeSent, sentLinks, type SentLink } from "@/cad/w28omezeni/sent-links";
import { reportGuiError } from "../gui-error-report";
import { RightChecks } from "./limit-choice";

const day = (t: number) => new Date(t).toLocaleDateString(cadLocale());

export function SentList({ onFlash }: { onFlash: (m: string) => void }) {
  const [list, setList] = useState<SentLink[]>(() => sentLinks());
  const [open, setOpen] = useState(false);
  useEffect(() => onSentLinks(() => setList(sentLinks())), []);
  if (!list.length) return null;
  return (
    <div data-sent-links className="border-t border-[#e3e8ee] pt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="font-semibold underline decoration-dotted max-sm:min-h-[40px]">
        {tr("Moje odkazy ({0})", list.length)}
      </button>
      {open && (
        <ul className="mt-2 max-h-72 space-y-2 overflow-auto">
          {list.map((l) => (
            <Row key={l.id} l={l} onFlash={onFlash} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ l, onFlash }: { l: SentLink; onFlash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const act = (f: () => Promise<string>) => {
    setBusy(true);
    void f()
      .then(onFlash, (e: Error) => {
        reportGuiError("share.rights", e);
        onFlash(e.message);
      })
      .finally(() => setBusy(false));
  };
  const set = (r: Right[]) =>
    act(async () => {
      const n = await changeRights(l, l.rights?.includes("edit") ? [...r, "edit"] : r);
      return tr("„{0}“: příjemce teď smí {1}", l.name, rightsText(n.rights ?? []));
    });
  return (
    <li data-sent-link={l.code} data-sent-rights={l.priv ? (l.rights ?? []).join(",") || "view" : "all"} className="rounded border border-[#e3e8ee] bg-[#f7f9fb] p-2 text-[12px]">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <strong>{l.name}</strong>
        <span className="font-mono text-[11.5px]">{groupShareCode(l.code)}</span>
        <span className="text-[#6b7785]">
          {day(l.at)} · {l.exp ? tr("platí do {0}", day(l.exp)) : tr("bez omezení platnosti")}
        </span>
        <button type="button" disabled={busy} data-sent-revoke onClick={() => act(async () => (await revokeSent(l), tr("Odkaz zneplatněn – šifrovaný dokument byl ze serveru smazán.")))} className="ml-auto underline decoration-dotted hover:text-brand max-sm:min-h-[40px]">
          {tr("Zneplatnit")}
        </button>
      </div>
      {l.priv ? <div className="mt-1.5"><RightChecks rights={(l.rights ?? []).filter((r) => r !== "edit")} list={LIVE_RIGHTS} onChange={set} disabled={busy} /></div> : <p className="mt-1 text-[#6b7785]">{tr("Bez omezení – příjemce model má celý, dodatečně omezit nejde.")}</p>}
    </li>
  );
}
