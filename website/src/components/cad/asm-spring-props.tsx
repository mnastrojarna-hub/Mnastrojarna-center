"use client";
/**
 * Panel komponenty sestavy – přezdívka instance a pružina mezi komponentami (vlna 15, balík asm).
 * Přezdívka (`vložit … jako "K48"`) se ukládá přímo do komponenty; pružinu panel zadá stejným textovým příkazem jako agent
 * (`sestava pružina #k mezi #a #b volná … blok … tuhost …`) – dosedací plochy, délku a sílu tak počítá jedna cesta (cad/asm-spring-agent.ts).
 */
import { useState } from "react";
import { aliasProblem, fmt } from "@/cad/agent-asm";
import { springGeom } from "@/cad/asm-spring-geom";
import { springWireOf, wireRate } from "@/cad/asm-spring-check";
import { solidOf, springVerdict } from "@/cad/asm-spring";
import { springFixCmd, springLostSideTexts, springRemoveCmd } from "@/cad/spring-lost";
import { springChangeAt } from "@/cad/w28pohyb/last-change";
import { tr } from "@/cad/i18n";
import type { AsmComponent, CadDoc } from "@/cad/types";
import { Num } from "./props";
import { AsmPickButton } from "./asm-pick";
import { flattenLeaves } from "./asm-flatten";
import type { PickGeo } from "@/cad/geo-pick";

/** QA3-U147: dosedací plocha vybraná kliknutím v modelu – F-číslo (u dílu v podsestavě F3@díl) do textového příkazu */
export type SeatPick = { comp: string; spec: string; text: string };
export function seatSpec(doc: CadDoc, g: PickGeo): SeatPick | string {
  if (g.ent !== "face" || g.kind !== "plane") return tr("Dosedací plocha pružiny musí být rovinná plocha (čelo, dno díry, osazení).");
  let spec = `F${g.index + 1}`;
  if (g.leaf) {
    const name = flattenLeaves(doc).find((l) => l.id === g.leaf)?.path.slice(-1)[0] ?? "";
    if (!name || /\s|"/.test(name)) return tr("Plocha dílu v podsestavě – vyberte ji ze seznamu dosedacích ploch nebo textem (sestava pružina … mezi \"A\" F3@díl …).");
    spec += `@${name}`;
  }
  return { comp: g.compId, spec, text: `${spec} · ${g.text}` };
}

/** řádek protokolu, který se ukáže v hlášce po příkazu z panelu (✓ / ⚠ / ✗ pružiny, jinak první ✗) */
export function springRunNote(out: string): string {
  const lines = out.split("\n").map((l) => l.trim());
  return lines.find((l) => /^[✓⚠✗] /.test(l) && /pružin|spring|feder/i.test(l)) ?? lines.find((l) => l.startsWith("✗")) ?? lines.find(Boolean) ?? "";
}

const label = "mb-1 block text-[11px] font-medium uppercase tracking-wider text-ink-700/55";

export function AsmInstanceProps({ c, doc, onChange, onRun }: { c: AsmComponent; doc: CadDoc; onChange: (p: Partial<AsmComponent>) => void; onRun?: (text: string) => void }) {
  const comps = doc.components ?? [];
  const ref = (id: string) => `#${comps.findIndex((x) => x.id === id) + 1}`;
  const [aliasErr, setAliasErr] = useState<string | null>(null);
  const g = c.source.kind === "part" ? springGeom(c.source.doc) : null;
  const s = c.spring;
  const others = comps.filter((x) => x.id !== c.id);
  const [a, setA] = useState(s?.a.compId ?? others[0]?.id ?? "");
  const [b, setB] = useState(s?.b.compId ?? others[1]?.id ?? others[0]?.id ?? "");
  const [free, setFree] = useState(s?.free ?? g?.length ?? 0);
  const [seatA, setSeatA] = useState<SeatPick | null>(null);
  const [seatB, setSeatB] = useState<SeatPick | null>(null);
  const [solid, setSolid] = useState(s?.solid ?? 0);
  const [rate, setRate] = useState(s?.rate ?? 0);
  // QA3-U146: hodnoty, které se použijí při 0 – tuhost z geometrie drátu, délka na doraz z modelu (ukázat PŘED potvrzením)
  const wire = c.source.kind === "part" ? springWireOf(c.source.doc) : null;
  const autoRate = wire ? wireRate(wire) : null;
  const autoSolid = wire?.Ln ?? g?.solid ?? null;
  const state = s?.length !== undefined ? springVerdict(s.seat ?? s.length, s.free, solidOf(c)) : null;
  // ztracená dosedací plocha (po změně dílu): uložená délka neplatí – žádné ✓ ani délka/síla, jen která plocha chybí (spring-lost.ts)
  const lost = s ? springLostSideTexts(doc, c) : [];
  return (
    <div className="space-y-3">
      <label className="block">
        <span className={label}>{tr("Přezdívka instance (vazby místo #k)")}</span>
        <input
          key={`${c.id}:alias:${c.alias ?? ""}`}
          defaultValue={c.alias ?? ""}
          aria-label={tr("Přezdívka instance (vazby místo #k)")}
          data-asm-alias
          placeholder={tr("např. K48")}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v === (c.alias ?? "")) return setAliasErr(null);
            const why = v ? aliasProblem(doc, v, c.id) : null;
            setAliasErr(why);
            if (why) return;
            onChange({ alias: v || undefined });
          }}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="w-full rounded-lg border border-ink-700/12 px-2.5 py-1.5 text-[13px] outline-none focus:border-brand"
        />
        {aliasErr && <span className="mt-1 block text-[11px] text-[#b42318]">{aliasErr}</span>}
      </label>
      {g && onRun && (
        // Q-U06 (vlna 24): obecný nástroj pružiny je sbalený, dokud komponenta pružinou není (u rotoru, pouzdra, šroubu nepřekáží)
        <details open={!!s} className="rounded border border-[#dfe5eb] p-2" data-asm-spring>
          <summary className="cursor-pointer px-1 text-[11px] font-semibold uppercase tracking-wider text-ink-700/60">{tr("Pružina mezi komponentami")}</summary>
          <div className="mt-2 space-y-2">
          {s && lost.length > 0 && (
            <p className="rounded border border-[#f3c4c0] bg-[#fef3f2] px-2 py-1 text-[11.5px] text-[#912018]" data-asm-spring-state data-asm-spring-lost={lost.length} data-vystraha="chyba">
              ✗ {tr("Ztracená dosedací plocha – délka a síla pružiny se nekontrolují:")}
              {lost.map((t) => (
                <span key={t} className="block">
                  {t}
                </span>
              ))}
              <span className="block">{tr("Vyberte komponenty A a B a klikněte na Upravit pružinu (dosedací plocha = nejbližší kolmá rovinná plocha), nebo textem: {0}", springFixCmd(doc, c))}</span>
            </p>
          )}
          {s && !lost.length && (
            <p className="text-[11.5px] text-[#4a5563]" data-asm-spring-state data-vystraha={state?.level === "error" ? "chyba" : state?.level === "warn" ? "pozor" : undefined}>
              {state?.level === "error" ? "✗" : state?.level === "warn" ? "⚠" : "✓"} {tr("délka {0} mm", fmt(s.length ?? s.free, 3))} · L0 {fmt(s.free, 3)}
              {solidOf(c) !== undefined ? ` · Ln ${fmt(solidOf(c)!, 3)}` : ""}
              {s.rate !== undefined && s.length !== undefined ? ` · F ${fmt(s.rate * (s.free - s.length), 1)} N` : ""}
              {state?.note ? ` – ${state.note}` : ""}
            </p>
          )}
          {/* KT28-07: co s pružinou udělala poslední změna vazby a co ji teď drží */}
          {s && !lost.length && springChangeAt(c.id, s.length) && (
            <p className="rounded border border-[#dfe5eb] bg-[#f7f9fb] px-2 py-1 text-[11.5px] text-[#4a5563]" data-asm-spring-change>
              {springChangeAt(c.id, s.length)}
            </p>
          )}
          {s && !lost.length && (
            <button type="button" data-asm-spring-hold onClick={() => onRun(`sestava pružiny ${ref(c.id)}`)} title={tr("Řekne, jestli délku pružiny drží vazby (nastavená poloha), nebo díl stojí v rovnováze pružin – volně či na dorazu.")} className="w-full rounded border border-[#cfd6de] px-2 py-1.5 text-[12px] hover:bg-[#f3f6f9]">
              {tr("Co pružinu drží: vazba, nebo rovnováha")}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [tr("Dosedá na (A)"), a, setA],
                [tr("Stlačuje (B)"), b, setB],
              ] as const
            ).map(([t, v, set]) => (
              <label key={t} className="block">
                <span className={label}>{t}</span>
                <select value={v} data-asm-spring-comp={t === tr("Dosedá na (A)") ? "a" : "b"} onChange={(e) => set(e.target.value)} className="w-full rounded border border-ink-700/12 px-1.5 py-1 text-[12px]">
                  {others.map((x) => (
                    <option key={x.id} value={x.id}>
                      {ref(x.id)} {x.alias ? `[${x.alias}] ` : ""}{x.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {/* QA3-U147: sedla kliknutím v modelu – klik na rovinnou plochu komponenty nastaví komponentu i dosedací plochu */}
          <div className="grid grid-cols-2 gap-2" data-asm-spring-seats>
            {(
              [
                ["a", seatA, setSeatA, setA, tr("Sedlo A")],
                ["b", seatB, setSeatB, setB, tr("Sedlo B")],
              ] as const
            ).map(([k, seat, setSeat, setComp, lbl]) => (
              <div key={k} className="min-w-0 space-y-1">
                <AsmPickButton
                  pick={`spring-seat-${k}`}
                  want="plane"
                  label={tr("{0} pružiny „{1}“", lbl, c.name)}
                  className="w-full"
                  onPick={(pg) => {
                    if (pg.compId === c.id) return tr("Sedlo je plocha jiné komponenty než samotné pružiny.");
                    const r = seatSpec(doc, pg);
                    if (typeof r === "string") return r;
                    setSeat(r);
                    setComp(r.comp);
                  }}
                >
                  {tr("{0} kliknutím", lbl)}
                </AsmPickButton>
                <p className="truncate text-[10.5px] text-[#4a5563]" data-asm-spring-seat={k} title={seat?.text}>
                  {seat ? seat.text : tr("plocha: nejbližší kolmá (automaticky)")}
                </p>
              </div>
            ))}
          </div>
          <Num label={tr("Volná délka L0")} value={free} min={0.1} step={0.5} onChange={setFree} />
          <div className="grid grid-cols-2 gap-2">
            <Num label={tr("Délka na doraz Ln (0 = z modelu)")} value={solid} min={0} step={0.5} onChange={setSolid} />
            <Num label={tr("Tuhost c (0 = automaticky)")} value={rate} min={0} step={0.5} suffix="N/mm" onChange={setRate} />
          </div>
          <p className="text-[11px] text-[#4a5664]" data-asm-spring-auto>
            {solid > 0 ? tr("Ln ručně {0} mm", fmt(solid, 3)) : autoSolid != null ? tr("Ln z modelu {0} mm", fmt(autoSolid, 3)) : tr("Ln z modelu (díl neurčuje – bez dorazu)")}
            {" · "}
            {rate > 0 ? tr("tuhost ručně {0} N/mm", fmt(rate, 3)) : autoRate != null && autoRate > 0 ? tr("tuhost z geometrie drátu {0} N/mm (EN 13906-1) – použije se v panelu i ve výpočtu", fmt(autoRate, 4)) : tr("tuhost z dílu nejde odvodit (není drátová pružina) – pro sílu ji zadejte ručně")}
          </p>
          <p className="text-[11px] text-[#6b7785]">{tr("Dosedací plochy: vybrané kliknutím, jinak nejbližší rovinná plocha komponenty kolmá na osu pružiny. Délka se přepočítá při každém přepočtu vazeb i v pohybové studii.")}</p>
          <div className="flex gap-2">
            <button
              type="button"
              data-asm-spring-apply
              disabled={!a || !b || a === b || !(free > 0)}
              // 0 = zrušit dřív zadanou hodnotu (blok 0 = délka na doraz z modelu, tuhost 0 = bez síly) – jinak by stará hodnota zůstala
              onClick={() => onRun(`sestava pružina ${ref(c.id)} mezi ${ref(a)}${seatA?.comp === a ? ` ${seatA.spec}` : ""} ${ref(b)}${seatB?.comp === b ? ` ${seatB.spec}` : ""} volná ${free}${solid > 0 || s?.solid !== undefined ? ` blok ${solid}` : ""}${rate > 0 || s?.rate !== undefined ? ` tuhost ${rate}` : ""}`)}
              className="cad-okno-storno flex-1 disabled:opacity-40"
            >
              {s ? tr("Upravit pružinu") : tr("Nastavit pružinu")}
            </button>
            {s && (
              <button type="button" onClick={() => onRun(springRemoveCmd(doc, c.id))} className="rounded border border-[#cfd6de] px-2 py-1.5 text-[12px] hover:bg-[#f3f6f9]">
                {tr("Odebrat")}
              </button>
            )}
          </div>
          </div>
        </details>
      )}
    </div>
  );
}
