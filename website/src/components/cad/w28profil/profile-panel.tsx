"use client";
/** OP28: horní část formuláře prvku z náčrtu – co se bere (celá skica / vybrané křivky) a co s neuzavřeným obrysem. */
import { useContext, useEffect, useMemo } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, Feature } from "@/cad/types";
import { openProfiles, type OpenProfile } from "@/cad/w28profil/open-profiles";
import { asSurface, clickPick, patchPicks, picksOf, sketchChoices, sketchRoles } from "@/cad/w28profil/pick";
import { loftOrder } from "@/cad/w28klikani/loft-order";
import type { ProfileSpot } from "@/cad/w28profil/profile-spots";
import { cn } from "@/lib/cn";
import { RefPickContext } from "../ref-field";
import { SpotList, btnMain, btnPlain } from "./spot-list";
import { setPickUi, usePickUi } from "./store";

export type ProfilePanelProps = {
  f: Feature;
  doc: CadDoc;
  onChange: (p: Partial<Feature>) => void;
  onZoom: (o: OpenProfile, s: ProfileSpot) => void;
  /** dopojit jedno místo, nebo všechna */
  onFix: (o: OpenProfile, s?: ProfileSpot) => void;
  onSurface: () => void;
  onSketch: (id: string) => void;
};

/** pole, do kterého jde další klepnutí: zvolené, jinak první nevyplněné, jinak první */
export function roleNow(f: Feature, role: string | null) {
  const roles = sketchRoles(f);
  return roles.find((r) => r.id === role) ?? roles.find((r) => !picksOf(f, r.id).length) ?? roles[0] ?? null;
}

export function ProfilePanel({ f, doc, onChange, onZoom, onFix, onSurface, onSketch }: ProfilePanelProps) {
  const ui = usePickUi();
  const ctx = useContext(RefPickContext);
  const setPeek = ctx?.setPeek;
  const roles = sketchRoles(f);
  const role = roleNow(f, ui.role);
  const open = useMemo(() => openProfiles(doc, f), [doc, f]);
  const empty = roles.length > 0 && roles.every((r) => !picksOf(f, r.id).length);
  // telefon: prvek bez náčrtu rovnou uvolní model, jinak není kam klepnout
  useEffect(() => {
    if (empty && typeof window !== "undefined" && window.innerWidth < 640) setPeek?.("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.id]);
  if (!role) return null;
  const name = (id: string) => doc.features.find((x) => x.id === id)?.name ?? "?";
  const say = (id: (typeof role)["id"]) => {
    const p = picksOf(f, id);
    if (!p.length) return tr("nevybráno");
    if (id === "sections") return p.map((x) => name(x.sketchId)).join(" → ");
    return `${name(p[0].sketchId)} · ${p[0].curves ? tr("vybrané křivky: {0}", p[0].curves.length) : tr("celá skica")}`;
  };
  const surface = asSurface(f);
  // výběr podle jména: skici leží přes sebe, křivka je malá, nebo prohlížeč nemá 3D zobrazení
  const choices = sketchChoices(doc.features, f, ui.all);
  const chosen = picksOf(f, role.id);
  // MO28-86: řezy šablonování jedním klikem, seřazené podle polohy rovin
  const order = role.id === "sections" && f.type === "loft" ? loftOrder(doc, f) : [];
  const ordered = order.length > 0 && order.join() === chosen.map((p) => p.sketchId).join();
  const fixable = open.some((o) => o.spots.some((s) => s.fix));
  return (
    <div className="mb-3 space-y-2" data-profile-panel>
      <div className="space-y-1">
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            data-profile-role={r.id}
            aria-pressed={r.id === role.id}
            onClick={() => (setPickUi({ role: r.id }), window.innerWidth < 640 && setPeek?.(""))}
            className={cn("flex min-h-[40px] w-full items-center gap-2 rounded border px-2.5 py-1 text-left text-[12.5px] sm:min-h-[32px]", r.id === role.id ? "border-[#2563eb] bg-[#eff6ff]" : "border-[#cfd6de] bg-white")}
          >
            <span className="shrink-0 font-semibold text-[#26303b]">{r.label}</span>
            <span className={cn("min-w-0 flex-1 truncate", picksOf(f, r.id).length ? "text-[#26303b]" : "text-amber-700")}>{say(r.id)}</span>
          </button>
        ))}
      </div>
      {role.partial && <ModeSwitch />}
      <p className="text-[12px] leading-snug text-[#52606d]">
        {role.id === "sections" ? tr("Klepejte v modelu na skici v pořadí, jak jdou za sebou. Druhé klepnutí skicu odebere.") : ui.mode === "curves" && role.partial ? tr("Klepnutí na křivku ji přidá nebo odebere, dvojité klepnutí vezme všechny navazující.") : tr("Klepněte v modelu na skicu.")}
      </p>
      {choices.length > 0 && (
        <div className="flex max-h-[132px] flex-wrap gap-1 overflow-y-auto" role="group" aria-label={tr("Skici k výběru")} data-profile-list>
          {choices.map((sk) => {
            const n = chosen.findIndex((p) => p.sketchId === sk.id);
            return (
              <button
                key={sk.id}
                type="button"
                data-profile-item={sk.id}
                aria-pressed={n >= 0}
                onClick={() => onChange(patchPicks(f, role.id, n >= 0 && role.id !== "sections" && !chosen[n].curves ? [] : clickPick(role, chosen, { sketch: sk, entity: "" }, "whole")))}
                className={cn("min-h-[40px] max-w-full truncate rounded border px-2.5 text-[12.5px] sm:min-h-[28px]", n >= 0 ? "border-[#2563eb] bg-[#eff6ff] font-semibold text-[#1d4ed8]" : "border-[#cfd6de] bg-white text-[#26303b] hover:bg-[#f4f6f8]")}
              >
                {role.id === "sections" && n >= 0 ? `${n + 1}. ${sk.name}` : sk.name}
              </button>
            );
          })}
        </div>
      )}
      {order.length > 1 && !ordered && (
        <button type="button" className={cn(btnMain, "w-full")} data-profile-order onClick={() => onChange(patchPicks(f, role.id, order.map((sketchId) => ({ sketchId }))))}>
          {tr("Vybrat všechny podle polohy ({0})", order.length)}
        </button>
      )}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={cn(btnPlain, "sm:hidden")} data-profile-peek onClick={() => setPeek?.("")}>
          {tr("Vybrat v modelu")}
        </button>
        {picksOf(f, role.id).length > 0 && (
          <button type="button" className={btnPlain} data-profile-clear onClick={() => onChange(patchPicks(f, role.id, []))}>
            {tr("Zrušit výběr")}
          </button>
        )}
        <button type="button" className={btnPlain} aria-pressed={ui.all} onClick={() => setPickUi({ all: !ui.all })}>
          {ui.all ? tr("Jen nepoužité skici") : tr("Ukázat všechny skici")}
        </button>
      </div>
      {open.map((o) => (
        <section key={o.sketch.id} data-profile-open={o.sketch.id} className="space-y-2 rounded border border-red-300 bg-red-50 p-2">
          <p className="text-[12.5px] font-semibold text-red-800">
            {o.loops ? tr("Skica „{0}“ má místa, která nejsou v pořádku ({1}).", o.sketch.name, o.spots.length) : tr("Obrys ve skice „{0}“ není uzavřený – těleso z něj nejde udělat.", o.sketch.name)}
          </p>
          <SpotList spots={o.spots} onZoom={(s) => (onZoom(o, s), window.innerWidth < 640 && setPeek?.(""))} onFix={(s) => onFix(o, s)} />
          <button type="button" className={btnPlain} onClick={() => onSketch(o.sketch.id)} data-profile-sketch>
            {tr("Opravit ručně ve skice")}
          </button>
        </section>
      ))}
      {open.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {fixable && (
            <button type="button" className={btnMain} data-profile-fix-all onClick={() => open.forEach((o) => onFix(o))}>
              {tr("Dopojit vše automaticky")}
            </button>
          )}
          {surface && (
            <button type="button" className={btnPlain} data-profile-surface onClick={onSurface} title={tr("Obrys se nechá, jak je, a místo tělesa vzniknou jen plochy.")}>
              {tr("Neopravovat, udělat jen plochy")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ModeSwitch() {
  const { mode } = usePickUi();
  return (
    <div className="flex shrink-0 rounded border border-[#cfd6de] bg-white p-0.5 text-[12.5px]" role="group" aria-label={tr("Co se vybírá")}>
      {(["whole", "curves"] as const).map((m) => (
        <button key={m} type="button" data-profile-mode={m} aria-pressed={mode === m} onClick={() => setPickUi({ mode: m })} className={cn("min-h-[36px] flex-auto whitespace-nowrap rounded px-2 sm:min-h-[26px]", mode === m ? "bg-[#26303b] font-semibold text-white" : "text-[#26303b] hover:bg-[#f3f6f9]")}>
          {m === "whole" ? tr("Celá skica") : tr("Vybrané křivky")}
        </button>
      ))}
    </div>
  );
}
