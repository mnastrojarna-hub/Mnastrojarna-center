"use client";
/** KT28-13: Ověření pohybu v panelu studie – co má vyjít (zdvih / natočení dílu), přepočet s polovičním krokem a čísla dokladu. */
import { useEffect, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { AsmEnv } from "@/cad/asm-agent";
import type { CadDoc } from "@/cad/types";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { chainLinks } from "@/cad/w28pohyb/chain-follow";
import type { MotionCheckCmd } from "@/cad/w28pohyb/motion-check-cmd";
import { physicsOf, proofSig } from "@/cad/w28pohyb/verdict-parts";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { cn } from "@/lib/cn";
import { reportGuiError } from "../gui-error-report";

export function MotionCheckRow({ doc, env, wait, disabled, onDoc }: { doc: CadDoc; env: () => AsmEnv; /** počká na běh příkazů */ wait: () => Promise<boolean>; disabled: boolean; onDoc: (d: CadDoc) => void }) {
  const [comp, setComp] = useState("");
  const [kind, setKind] = useState<"stroke" | "turn">("stroke");
  const [value, setValue] = useState("");
  const [tol, setTol] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const docRef = useRef(doc);
  docRef.current = doc;
  const list = doc.motion?.check ?? [];
  const phys = physicsOf(doc);
  const old = !!doc.motion?.proof && doc.motion.proof.sig !== proofSig(doc);
  useEffect(() => {
    let dead = false;
    if (!doc.motion?.proof || old) return setLines([]);
    import("@/cad/w28pohyb/motion-proof").then((m) => !dead && setLines(m.proofLines(doc).slice(1)), (e) => quiet(e, "motion-check-row.load", null));
    return () => {
      dead = true;
    };
  }, [doc, old]);
  if (phys === "none") return null;
  const links = chainLinks(doc);
  const comps = (doc.components ?? []).filter((c) => !c.fixed && !links.has(c.id));
  const sel = comps.some((c) => c.id === comp) ? comp : (comps[0]?.id ?? "");
  const run = async (cmd: MotionCheckCmd) => {
    setErr("");
    setBusy(true);
    try {
      if (!(await wait())) return;
      const d = docRef.current;
      const { applyMotionCheck } = await import("@/cad/w28pohyb/motion-proof");
      const r = await applyMotionCheck(d, cmd, env());
      const now = docRef.current;
      // sestava se mezitím změnila (nebo je otevřená jiná) → výsledek k ní nepatří
      if (now.name !== d.name || proofSig(now) !== proofSig(d)) return setErr(tr("Sestava se během ověření změnila – spusťte ho znovu."));
      onDoc({ ...now, motion: { ...now.motion!, check: r.doc.motion!.check, proof: r.doc.motion!.proof } });
    } catch (e) {
      reportGuiError("model.motion-check", e);
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const add = () => {
    // pole berou i vzorec (57,5-27,5); chybné zadání v poli zůstane a hláška řekne proč
    const v = evalNumText(value, getNumScope(), { min: 0 });
    const t = tol.trim() ? evalNumText(tol, getNumScope(), { min: 0.0001 }) : null;
    const i = (doc.components ?? []).findIndex((c) => c.id === sel);
    if (!v.ok) return setErr(v.error);
    if (t && !t.ok) return setErr(t.error);
    if (i < 0) return;
    void run({ k: "set", comp: `#${i + 1}`, kind, value: v.value, ...(t?.ok ? { tol: t.value } : {}) });
  };
  const field = "min-w-0 rounded border border-[#cfd6de] bg-white px-1 py-1 text-[11.5px]";
  const btn = "rounded border border-[#cfd6de] bg-white px-2 py-1 text-[11.5px] hover:bg-[#f3f6f9] disabled:opacity-50";
  return (
    <div data-motion-check={phys} className="space-y-1.5 border-t border-[#e3e8ee] pt-2 text-[11px] leading-snug">
      <p className="flex items-center justify-between gap-2 font-semibold text-[#272425]">
        {tr("Ověření pohybu")}
        <span data-motion-physics={phys} className={cn("rounded px-1.5 py-0.5 font-semibold", phys === "ok" ? "bg-[#e6f4ea] text-[#1e6b34]" : phys === "fail" ? "bg-[#fde8e7] text-[#912018]" : "bg-[#fff4e5] text-[#8a5300]")}>
          {phys === "ok" ? tr("ověřeno") : phys === "fail" ? tr("nevyhovuje") : tr("neověřeno")}
        </span>
      </p>
      {phys === "unchecked" && (
        <p className="text-[#6b7785]">{old ? tr("Sestava nebo studie se od ověření změnila – ověřte pohyb znovu.") : list.length ? tr("Kritérium je zadané – teď pohyb ověřte.") : tr("Zadejte, co má z pohybu vyjít (třeba zdvih dílu). Bez toho je výsledek jen spočítaný, ne ověřený.")}</p>
      )}
      {list.map((c, i) => (
        <p key={i} data-motion-check-item className="flex items-center justify-between gap-2 rounded bg-[#f3f6f9] px-2 py-1">
          <span className="min-w-0 break-words">{`${doc.components?.find((x) => x.id === c.comp)?.name ?? "?"} · ${c.kind === "stroke" ? tr("zdvih") : tr("natočení")} ${String(c.value).replace(".", ",")}${c.kind === "stroke" ? " mm" : "°"} ±${String(c.tol).replace(".", ",")}`}</span>
          <button type="button" data-motion-check-del={i + 1} disabled={busy} onClick={() => void run({ k: "remove", no: i + 1 })} aria-label={tr("Smazat kritérium")} title={tr("Smazat kritérium")} className="shrink-0 px-1.5 text-[13px] text-[#6b7785] hover:text-brand">
            ×
          </button>
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        <select data-motion-check-comp aria-label={tr("Díl")} value={sel} onChange={(e) => setComp(e.target.value)} className={cn(field, "max-w-[130px] flex-1")}>
          {comps.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select data-motion-check-kind aria-label={tr("Co má vyjít")} value={kind} onChange={(e) => setKind(e.target.value as "stroke" | "turn")} className={field}>
          <option value="stroke">{tr("zdvih")}</option>
          <option value="turn">{tr("natočení")}</option>
        </select>
        <input data-motion-check-value aria-label={tr("Hodnota")} inputMode="decimal" value={value} placeholder={kind === "stroke" ? "mm" : "°"} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} className={cn(field, "w-[58px]")} />
        <label className="flex items-center gap-1">
          ±
          <input data-motion-check-tol aria-label={tr("Tolerance")} inputMode="decimal" value={tol} placeholder={kind === "stroke" ? "0,1" : "0,5"} onChange={(e) => setTol(e.target.value)} className={cn(field, "w-[46px]")} />
        </label>
        <button type="button" data-motion-check-add disabled={busy || !sel} onClick={add} className={btn}>
          {tr("Přidat kritérium")}
        </button>
      </div>
      <button type="button" data-motion-check-run disabled={busy || disabled} onClick={() => void run({ k: "prove" })} title={tr("Spočítá studii i s polovičním krokem a porovná zdvih, chybu vazeb a rozdíl obou výpočtů.")} className={cn(btn, "w-full font-semibold")}>
        {busy ? tr("Ověřuji…") : tr("Ověřit pohyb")}
      </button>
      {err && <p data-motion-check-error data-vystraha="chyba" className="rounded bg-brand/10 px-2 py-1 text-brand-600">{err}</p>}
      {lines.map((l, i) => (
        <p key={i} data-motion-check-line className={/⚠/.test(l) ? "text-[#912018]" : "text-[#4a5664]"}>
          {l.trim()}
        </p>
      ))}
    </div>
  );
}
