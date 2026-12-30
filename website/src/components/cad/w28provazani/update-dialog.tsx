"use client";
/**
 * Okno „Co po změně neodpovídá“ (BD28-15 až 17): řádek = jedna změna se starou a novou hodnotou a zaškrtnutím. Otevřením se
 * nic nemění; provede se jen zaškrtnuté. Seznam i provedení dělá příkaz `aktualizovat výstupy` (cad/w28provazani), okno ho jen
 * kreslí. Rozpor (jiná hodnota v modelu i na výkresu) nemá předvolbu, vydaný výkres se nabízí nezaškrtnutý.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/cad/i18n";
import { lastPlan, type LinkPlan, type LinkRow, type Side } from "@/cad/w28provazani/plan";
import { reportGuiError } from "../gui-error-report";
import { Btn, Modal } from "../ui";

type Choice = Side | "on" | "off";
const first = (r: LinkRow): Choice => (r.act === "ask" || r.act === "revision" ? "off" : (r.side ?? "on"));
const val = (s: string | undefined) => s || tr("není");
const TAP = "h-6 w-6 shrink-0 accent-[#e03930]";

const GROUPS: { id: string; label: () => string; of: (r: LinkRow) => boolean }[] = [
  { id: "ask", label: () => tr("Rozpor: hodnotu změnil model i výkres. Vyberte, která platí"), of: (r) => r.act === "ask" },
  { id: "model", label: () => tr("Z výkresu do modelu"), of: (r) => r.kind === "tol" && r.act !== "ask" && r.side === "sheet" },
  { id: "sheet", label: () => tr("Z modelu na výkres"), of: (r) => r.kind === "sheet" || (r.kind === "tol" && r.act !== "ask" && r.side === "model") },
  { id: "faces", label: () => tr("Údaje u ploch"), of: (r) => r.kind === "faces" },
  { id: "file", label: () => tr("Soubory"), of: (r) => r.kind === "file" },
  { id: "foreign", label: () => tr("Cizí soubor (jen porovnat, nepřepíše se)"), of: (r) => r.kind === "foreign" },
];

/** stará → nová hodnota; u rozporu a převzetí hodnoty tolerance obě strany */
function Change({ r }: { r: LinkRow }) {
  if (r.kind === "tol" && r.act !== "ask")
    return (
      <span data-link-change className="block text-[13px]">
        <span className="text-[#5b6776] line-through">{val(r.was)}</span> → <b>{val(r.now)}</b>
      </span>
    );
  return r.now ? <span data-link-change className="block text-[12.5px] text-[#4a5563] [overflow-wrap:anywhere]">{r.now}</span> : null;
}

function RowView({ r, v, set, off }: { r: LinkRow; v: Choice; set: (c: Choice) => void; off: boolean }) {
  const title = r.kind === "tol" ? `${r.text} · ${tr("výkres {0}", r.sheet!)}` : r.text;
  if (r.act === "ask") {
    const opts: { id: Choice; label: string; value?: string }[] = [
      { id: "model", label: tr("Platí model"), value: val(r.model) },
      { id: "sheet", label: tr("Platí výkres"), value: val(r.onSheet) },
      { id: "off", label: tr("Nechat být") },
    ];
    return (
      <li data-link-row={r.key} data-link-act={r.act} className="py-2">
        <span className="block text-[13px] font-semibold">{title}</span>
        <div role="radiogroup" aria-label={title} className="mt-1 grid grid-cols-3 gap-1.5">
          {opts.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={v === o.id} disabled={off} data-link-side={o.id} onClick={() => set(o.id)} className={cn("min-h-11 rounded-lg border px-2 py-1 text-left text-[12.5px] leading-tight", v === o.id ? "border-brand bg-brand/5 font-semibold shadow-[inset_0_0_0_1px_#E03930]" : "border-[#cfd6de] bg-white")}>
              {o.label}
              {o.value && <b className="block text-[14px]">{o.value}</b>}
            </button>
          ))}
        </div>
      </li>
    );
  }
  return (
    <li data-link-row={r.key} data-link-act={r.act}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
        <input type="checkbox" className={TAP} checked={v !== "off"} disabled={off} onChange={(e) => set(e.target.checked ? (r.side ?? "on") : "off")} />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block text-[13px] font-semibold [overflow-wrap:anywhere]">{title}</span>
          <Change r={r} />
          {r.act === "revision" && <span className="block text-[12px] text-[#8a5a00]">{tr("Výkres je vydaný. Vydaná revize zůstane, vznikne nová revize {0}.", r.rev ?? "")}</span>}
        </span>
      </label>
    </li>
  );
}

export function UpdateDialog({ run, onClose }: { run: (cmd: string) => Promise<string>; onClose: () => void }) {
  const [plan, setPlan] = useState<LinkPlan | null>(null);
  const [pick, setPick] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState<"plan" | "apply" | null>("plan");
  const [done, setDone] = useState<{ ok: number; bad: string[] } | null>(null);
  const [fail, setFail] = useState("");
  const runRef = useRef(run);
  runRef.current = run;

  /** nabídka z nynějšího dokumentu; `cmd` navíc něco provede */
  const load = useCallback(async (cmd = "aktualizovat výstupy") => {
    const before = lastPlan();
    const t = await runRef.current(cmd);
    const p = lastPlan();
    const bad = t.split("\n").map((x) => x.trim()).filter((x) => /^[✗⚠]/.test(x));
    if (!p || p === before) throw new Error(bad[0]?.replace(/^[✗⚠]\s*/, "") ?? tr("Nabídku se nepodařilo sestavit."));
    setPlan(p);
    setPick(Object.fromEntries(p.rows.map((r) => [r.key, first(r)])));
    return t;
  }, []);
  const guard = useCallback(async (what: "plan" | "apply", fn: () => Promise<unknown>) => {
    setBusy(what);
    setFail("");
    try {
      await fn();
    } catch (e) {
      reportGuiError("outputs.links", e);
      setFail(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void guard("plan", () => load());
  }, [guard, load]);

  const rows = plan?.rows ?? [];
  const chosen = rows.filter((r) => (pick[r.key] ?? "off") !== "off");
  const apply = () =>
    guard("apply", async () => {
      const args = chosen.map((r) => `"${r.key}${r.kind === "tol" ? `=${pick[r.key] === "model" ? "model" : "výkres"}` : ""}"`);
      const t = await load(`aktualizovat výstupy ${args.join(" ")}`);
      const bad = t.split("\n").map((x) => x.trim()).filter((x) => x.startsWith("⚠") && x.includes(tr("neaktualizováno: {0}", "")));
      setDone({ ok: Math.max(0, chosen.length - bad.length), bad });
    });

  const footer = (
    <>
      <Btn onClick={onClose} className="min-h-11 sm:min-h-9">{rows.length && !busy ? tr("Teď ne") : tr("Zavřít")}</Btn>
      {rows.length > 0 && (
        <Btn primary disabled={!!busy || !chosen.length} onClick={() => void apply()} className="min-h-11 sm:min-h-9">
          <span data-link-apply={chosen.length}>{busy === "apply" ? tr("Aktualizuji…") : tr("Aktualizovat vybrané ({0})", chosen.length)}</span>
        </Btn>
      )}
    </>
  );
  return (
    <Modal title={tr("Co po změně neodpovídá")} icon="fileRefresh" onClose={onClose} width="max-w-2xl" capture footer={footer}>
      <div data-link-dialog={busy ?? "ready"} className="grid gap-3 text-[13px]">
        {done && (
          <div role="status" data-link-done={done.ok} className="rounded-lg border border-[#b7dfc3] bg-[#f0faf3] px-3 py-2">
            {tr("✓ Aktualizováno: {0}", done.ok)}
          </div>
        )}
        {done?.bad.map((b) => (
          <div key={b} role="alert" className="rounded-lg border border-[#e9b949] bg-[#fffaf0] px-3 py-2 [overflow-wrap:anywhere]">{b.replace(/^⚠\s*/, "")}</div>
        ))}
        {fail && <div role="alert" data-link-fail className="rounded-lg border border-[#c22f27]/40 bg-[#fdf3f2] px-3 py-2 text-[#8f1d17] [overflow-wrap:anywhere]">{fail}</div>}
        {busy === "plan" && <p role="status">{tr("Porovnávám model, výkresy a soubory…")}</p>}
        {!busy && !fail && plan && !rows.length && <p data-link-empty>{tr("Výkresy, údaje u ploch i soubory odpovídají modelu.")}</p>}
        {rows.length > 0 && !done && <p className="text-[#4a5563]">{tr("Zatím se nic nezměnilo. Provede se jen to, co necháte zaškrtnuté.")}</p>}
        {GROUPS.map((g) => {
          const l = rows.filter(g.of);
          if (!l.length) return null;
          return (
            <section key={g.id} data-link-group={g.id}>
              <h3 className="border-b border-[#d5dbe3] pb-1 text-[12.5px] font-bold text-[#272425]">{g.label()}</h3>
              <ul className="divide-y divide-[#e6eaef]">
                {l.map((r) => (
                  <RowView key={r.key} r={r} v={pick[r.key] ?? "off"} off={!!busy} set={(c) => setPick((o) => ({ ...o, [r.key]: c }))} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
